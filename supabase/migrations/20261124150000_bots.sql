-- Bots nas cadeiras vazias.
--
-- Um bot é um jogador da mesa sem usuário: room_players.user_id fica nulo e bot_level e
-- bot_name ficam preenchidos. O anfitrião coloca bots em qualquer cadeira livre da mesa em
-- espera (com 1, 2 ou 3 pessoas) e tira quando quiser. As jogadas dos bots são escolhidas
-- pelas Server Functions, com a lógica pura de src/lib/game/bot, e gravadas pelo mesmo
-- record_moves() das jogadas humanas.
--
-- - room_players ganha uma chave própria (id), porque user_id deixa de identificar a linha.
--   (room_id, user_id) continua único para as pessoas; nulos não conflitam.
-- - hands.user_id também fica nulo nas mãos dos bots. A policy de leitura das mãos compara
--   com auth.uid(), então ninguém lê a mão de um bot.
-- - Bot conta sempre como pronto e nunca vira anfitrião: a mesa fecha quando a última
--   pessoa sai, mesmo com bots sentados.
--
-- As funções são executadas só pelo service_role, a partir das Server Functions.

create type public.bot_level as enum ('easy', 'medium', 'hard');

-- A chave antiga (room_id, user_id) sai antes de user_id aceitar nulo: coluna de chave
-- primária não pode ser nula.
alter table public.room_players drop constraint room_players_pkey;

alter table public.room_players
  add column id uuid not null default gen_random_uuid(),
  add column bot_level public.bot_level,
  add column bot_name text
    constraint room_players_bot_name_length check (char_length(bot_name) between 1 and 40),
  alter column user_id drop not null;

alter table public.room_players add constraint room_players_pkey primary key (id);
alter table public.room_players
  add constraint room_players_room_user_key unique (room_id, user_id),
  add constraint room_players_person_or_bot check (
    (user_id is not null and bot_level is null and bot_name is null)
    or (user_id is null and bot_level is not null and bot_name is not null)
  );

comment on column public.room_players.bot_level is 'Nível do bot; preenchido = cadeira ocupada por um bot (sem usuário).';
comment on column public.room_players.bot_name is 'Nome exibido do bot.';

alter table public.hands alter column user_id drop not null;

comment on column public.hands.user_id is 'Dono da mão; nulo na mão de um bot.';

-- Entrada pelo código: só muda o nome da constraint do upsert ------------------------------

create or replace function public.join_room(p_code text, p_user_id uuid)
returns table (status text, room_id uuid, seat smallint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
  v_current_seat smallint;
  v_free_seat smallint;
begin
  select r.* into v_room
  from public.rooms r
  where r.code = p_code
  for update;

  if not found then
    return query select 'not_found'::text, null::uuid, null::smallint;
    return;
  end if;

  select rp.seat into v_current_seat
  from public.room_players rp
  where rp.room_id = v_room.id
    and rp.user_id = p_user_id
    and rp.left_at is null;

  if found then
    return query select 'already_member'::text, v_room.id, v_current_seat;
    return;
  end if;

  if v_room.status = 'playing' then
    return query select 'started'::text, v_room.id, null::smallint;
    return;
  end if;

  if v_room.status = 'finished' then
    return query select 'closed'::text, v_room.id, null::smallint;
    return;
  end if;

  -- Primeiro lugar livre (bots ocupam o lugar como qualquer jogador).
  select s.seat::smallint into v_free_seat
  from generate_series(0, v_room.max_players - 1) as s (seat)
  where not exists (
    select 1
    from public.room_players rp
    where rp.room_id = v_room.id
      and rp.seat = s.seat
      and rp.left_at is null
  )
  order by s.seat
  limit 1;

  if v_free_seat is null then
    return query select 'full'::text, v_room.id, null::smallint;
    return;
  end if;

  insert into public.room_players as rp (room_id, user_id, seat)
  values (v_room.id, p_user_id, v_free_seat)
  on conflict on constraint room_players_room_user_key do update
    set seat = excluded.seat,
        left_at = null,
        is_ready = false,
        joined_at = now();

  return query select 'joined'::text, v_room.id, v_free_seat;
end;
$$;

-- Saída: o anfitrião passa para a próxima pessoa; sem pessoas, a mesa fecha ---------------

create or replace function public.leave_room(p_room_id uuid, p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
  v_next_host uuid;
begin
  select r.* into v_room
  from public.rooms r
  where r.id = p_room_id
  for update;

  if not found then
    return 'not_found';
  end if;

  update public.room_players rp
    set left_at = now(), is_ready = false
    where rp.room_id = p_room_id
      and rp.user_id = p_user_id
      and rp.left_at is null;

  if not found then
    return 'not_member';
  end if;

  -- Quem ficou há mais tempo na mesa vira o novo anfitrião. Bots não contam.
  select rp.user_id into v_next_host
  from public.room_players rp
  where rp.room_id = p_room_id
    and rp.left_at is null
    and rp.user_id is not null
  order by rp.joined_at, rp.seat
  limit 1;

  if v_next_host is null then
    update public.rooms set status = 'finished' where id = p_room_id;
    return 'closed';
  end if;

  if v_room.host_id = p_user_id then
    update public.rooms set host_id = v_next_host where id = p_room_id;
    return 'host_transferred';
  end if;

  return 'left';
end;
$$;

-- Bots na sala de espera ------------------------------------------------------------------

create function public.add_bot(
  p_room_id uuid,
  p_user_id uuid,
  p_seat smallint,
  p_level public.bot_level,
  p_name text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
begin
  -- Trava a mesa: não disputa o lugar com join_room() nem com outro bot.
  select r.* into v_room
  from public.rooms r
  where r.id = p_room_id
  for update;

  if not found then
    return 'not_found';
  end if;

  if v_room.host_id <> p_user_id then
    return 'not_host';
  end if;

  if v_room.status <> 'waiting' then
    return 'not_waiting';
  end if;

  if p_seat is null or p_seat < 0 or p_seat >= v_room.max_players then
    return 'invalid_seat';
  end if;

  if exists (
    select 1
    from public.room_players rp
    where rp.room_id = p_room_id
      and rp.seat = p_seat
      and rp.left_at is null
  ) then
    return 'seat_taken';
  end if;

  insert into public.room_players (room_id, seat, is_ready, bot_level, bot_name)
  values (p_room_id, p_seat, true, p_level, p_name);

  return 'ok';
end;
$$;

comment on function public.add_bot(uuid, uuid, smallint, public.bot_level, text) is
  'O anfitrião coloca um bot em uma cadeira livre da mesa em espera, com a mesa travada.';

revoke execute on function public.add_bot(uuid, uuid, smallint, public.bot_level, text)
  from public, anon, authenticated;
grant execute on function public.add_bot(uuid, uuid, smallint, public.bot_level, text)
  to service_role;

create function public.remove_bot(p_room_id uuid, p_user_id uuid, p_bot_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
begin
  -- Trava a mesa: a partida não começa no meio da remoção.
  select r.* into v_room
  from public.rooms r
  where r.id = p_room_id
  for update;

  if not found then
    return 'not_found';
  end if;

  if v_room.host_id <> p_user_id then
    return 'not_host';
  end if;

  if v_room.status <> 'waiting' then
    return 'not_waiting';
  end if;

  delete from public.room_players rp
    where rp.id = p_bot_id
      and rp.room_id = p_room_id
      and rp.bot_level is not null;

  if not found then
    return 'not_bot';
  end if;

  return 'ok';
end;
$$;

comment on function public.remove_bot(uuid, uuid, uuid) is
  'O anfitrião tira um bot da mesa em espera, com a mesa travada.';

revoke execute on function public.remove_bot(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.remove_bot(uuid, uuid, uuid) to service_role;

-- Início da partida: bot conta sempre como pronto -----------------------------------------

create or replace function public.start_match(
  p_room_id uuid,
  p_user_id uuid,
  p_hands jsonb,
  p_starting_seat smallint
)
returns table (status text, match_id uuid, round_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
  v_players integer;
  v_ready integer;
  v_match_id uuid;
  v_round_id uuid;
begin
  select r.* into v_room
  from public.rooms r
  where r.id = p_room_id
  for update;

  if not found then
    return query select 'not_found'::text, null::uuid, null::uuid;
    return;
  end if;

  if v_room.host_id <> p_user_id then
    return query select 'not_host'::text, null::uuid, null::uuid;
    return;
  end if;

  if v_room.status <> 'waiting' then
    return query select 'not_waiting'::text, null::uuid, null::uuid;
    return;
  end if;

  select count(*), count(*) filter (where rp.is_ready or rp.bot_level is not null)
    into v_players, v_ready
  from public.room_players rp
  where rp.room_id = p_room_id
    and rp.left_at is null;

  if v_room.max_players <> 4 or v_players <> 4 or v_ready <> 4 then
    return query select 'not_ready'::text, null::uuid, null::uuid;
    return;
  end if;

  if not private.is_valid_deal(p_hands)
    or p_starting_seat is null
    or p_starting_seat not between 0 and 3
    or not private.has_double_six(p_hands -> p_starting_seat::integer) then
    return query select 'invalid_deal'::text, null::uuid, null::uuid;
    return;
  end if;

  insert into public.matches as m (room_id)
  values (p_room_id)
  returning m.id into v_match_id;

  insert into public.rounds as r (match_id, number, starting_seat, current_seat, board)
  values (
    v_match_id, 1, p_starting_seat, p_starting_seat,
    '{"tiles": [], "openingTile": [6, 6]}'::jsonb
  )
  returning r.id into v_round_id;

  insert into public.hands (round_id, seat, user_id, tiles)
  select v_round_id, rp.seat, rp.user_id, p_hands -> rp.seat::integer
  from public.room_players rp
  where rp.room_id = p_room_id
    and rp.left_at is null;

  update public.rooms
    set status = 'playing', last_activity_at = now()
    where id = p_room_id;

  return query select 'started'::text, v_match_id, v_round_id;
end;
$$;
