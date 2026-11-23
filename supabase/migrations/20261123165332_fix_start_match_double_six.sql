-- Corrige a checagem do carroção de seis em start_match() e start_next_round().
--
-- As funções usavam `mão @> '[[6, 6]]'`, mas a contenção de jsonb não respeita repetição:
-- [0, 6] @> [6, 6] é verdade, então quem tinha o 0|6 (ou qualquer peça com 6) passava por
-- dono do 6|6. Agora a checagem compara peça a peça.

create function private.has_double_six(p_hand jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(p_hand) = 'array' then
      exists (select 1 from jsonb_array_elements(p_hand) t where t.value = '[6, 6]'::jsonb)
    else false
  end;
$$;

comment on function private.has_double_six(jsonb) is 'Diz se a mão tem o carroção de seis (6|6).';

revoke execute on function private.has_double_six(jsonb) from public, anon, authenticated;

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
  -- Trava a mesa: um segundo início (ou uma entrada/saída) espera este terminar.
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

  select count(*), count(*) filter (where rp.is_ready)
    into v_players, v_ready
  from public.room_players rp
  where rp.room_id = p_room_id
    and rp.left_at is null;

  if v_room.max_players <> 4 or v_players <> 4 or v_ready <> 4 then
    return query select 'not_ready'::text, null::uuid, null::uuid;
    return;
  end if;

  -- Na primeira rodada sai quem tem o carroção de seis.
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

comment on function public.start_match(uuid, uuid, jsonb, smallint) is
  'Cria a partida e a primeira rodada, grava as mãos e passa a mesa para playing, com a mesa travada.';

revoke execute on function public.start_match(uuid, uuid, jsonb, smallint) from public, anon, authenticated;
grant execute on function public.start_match(uuid, uuid, jsonb, smallint) to service_role;

-- Rodadas seguintes --------------------------------------------------------------------------

create or replace function public.start_next_round(
  p_match_id uuid,
  p_hands jsonb,
  p_starting_seat smallint
)
returns table (status text, round_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.matches%rowtype;
  v_previous public.rounds%rowtype;
  v_players integer;
  v_round_id uuid;
begin
  -- Trava a partida: duas chamadas para a mesma rodada nunca criam duas rodadas.
  select m.* into v_match
  from public.matches m
  where m.id = p_match_id
  for update;

  if not found then
    return query select 'not_found'::text, null::uuid;
    return;
  end if;

  if v_match.status <> 'playing' then
    return query select 'match_over'::text, null::uuid;
    return;
  end if;

  select r.* into v_previous
  from public.rounds r
  where r.match_id = p_match_id
  order by r.number desc
  limit 1;

  if not found then
    return query select 'not_found'::text, null::uuid;
    return;
  end if;

  if v_previous.status <> 'finished' then
    return query select 'round_in_progress'::text, v_previous.id;
    return;
  end if;

  select count(*) into v_players
  from public.room_players rp
  where rp.room_id = v_match.room_id
    and rp.left_at is null;

  if v_players <> 4 then
    return query select 'missing_players'::text, null::uuid;
    return;
  end if;

  -- Sai quem venceu a rodada anterior, com qualquer peça. Depois de um trancado empatado
  -- não há vencedor: volta a sair quem tem o carroção de seis, com ele.
  if not private.is_valid_deal(p_hands)
    or p_starting_seat is null
    or p_starting_seat not between 0 and 3
    or (v_previous.winner_seat is not null and p_starting_seat <> v_previous.winner_seat)
    or (v_previous.winner_seat is null
        and not private.has_double_six(p_hands -> p_starting_seat::integer)) then
    return query select 'invalid_deal'::text, null::uuid;
    return;
  end if;

  insert into public.rounds as r (match_id, number, starting_seat, current_seat, board)
  values (
    p_match_id, v_previous.number + 1, p_starting_seat, p_starting_seat,
    case
      when v_previous.winner_seat is null then '{"tiles": [], "openingTile": [6, 6]}'::jsonb
      else '{"tiles": [], "openingTile": null}'::jsonb
    end
  )
  returning r.id into v_round_id;

  insert into public.hands (round_id, seat, user_id, tiles)
  select v_round_id, rp.seat, rp.user_id, p_hands -> rp.seat::integer
  from public.room_players rp
  where rp.room_id = v_match.room_id
    and rp.left_at is null;

  update public.rooms
    set last_activity_at = now()
    where id = v_match.room_id;

  return query select 'started'::text, v_round_id;
end;
$$;

comment on function public.start_next_round(uuid, jsonb, smallint) is
  'Cria a próxima rodada da partida e grava as mãos, com a partida travada.';

revoke execute on function public.start_next_round(uuid, jsonb, smallint) from public, anon, authenticated;
grant execute on function public.start_next_round(uuid, jsonb, smallint) to service_role;
