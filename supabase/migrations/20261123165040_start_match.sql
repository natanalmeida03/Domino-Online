-- Início da partida e das rodadas seguintes.
--
-- O servidor (Server Functions) embaralha e distribui as peças com a lógica pura de
-- src/lib/game e chama estas funções com o cliente administrativo. Cada função trava a
-- linha da mesa (ou da partida) com select ... for update e faz tudo em uma transação só:
-- cria a partida/rodada, grava as mãos e muda o status. Assim, duas chamadas ao mesmo
-- tempo rodam uma depois da outra e a segunda encontra a partida já começada.
--
-- As funções conferem de novo a distribuição recebida (28 peças sem repetição, 7 por
-- jogador, no máximo 5 buchas cada) e o lugar de quem começa, para nunca gravar uma
-- rodada inválida mesmo que a Server Function tenha um bug.
--
-- Só o service_role executa.

-- Quem venceu a rodada (quem bateu, ou o jogador da dupla vencedora no trancado). É quem
-- começa a rodada seguinte. Fica nulo no trancado empatado.
alter table public.rounds
  add column winner_seat smallint
    constraint rounds_winner_seat_range check (winner_seat between 0 and 3),
  add constraint rounds_winner_seat_matches_team
    check (winner_seat is null or winner_team = winner_seat % 2);

comment on column public.rounds.winner_seat is
  'Lugar de quem venceu a rodada; começa a próxima. Nulo no trancado empatado.';

-- Validação da distribuição ------------------------------------------------------------------

create function private.is_valid_deal(p_hands jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_hand jsonb;
  v_tile jsonb;
  v_a numeric;
  v_b numeric;
  v_key text;
  v_seen text[] := '{}';
  v_doubles integer;
begin
  if jsonb_typeof(p_hands) is distinct from 'array' or jsonb_array_length(p_hands) <> 4 then
    return false;
  end if;

  for v_hand in select value from jsonb_array_elements(p_hands) loop
    if jsonb_typeof(v_hand) <> 'array' or jsonb_array_length(v_hand) <> 7 then
      return false;
    end if;

    v_doubles := 0;
    for v_tile in select value from jsonb_array_elements(v_hand) loop
      if jsonb_typeof(v_tile) <> 'array'
        or jsonb_array_length(v_tile) <> 2
        or jsonb_typeof(v_tile -> 0) <> 'number'
        or jsonb_typeof(v_tile -> 1) <> 'number' then
        return false;
      end if;

      v_a := (v_tile ->> 0)::numeric;
      v_b := (v_tile ->> 1)::numeric;
      -- Peça normalizada como [menor, maior], com valores inteiros de 0 a 6.
      if v_a <> trunc(v_a) or v_b <> trunc(v_b) or v_a < 0 or v_b > 6 or v_a > v_b then
        return false;
      end if;

      v_key := v_a::text || '|' || v_b::text;
      if v_key = any (v_seen) then
        return false;
      end if;
      v_seen := v_seen || v_key;

      if v_a = v_b then
        v_doubles := v_doubles + 1;
      end if;
    end loop;

    if v_doubles > 5 then
      return false;
    end if;
  end loop;

  -- 28 peças distintas e normalizadas de 0 a 6 são exatamente o jogo completo.
  return true;
end;
$$;

comment on function private.is_valid_deal(jsonb) is
  'Confere a distribuição: 4 mãos de 7 peças, as 28 peças sem repetição, até 5 buchas por mão.';

revoke execute on function private.is_valid_deal(jsonb) from public, anon, authenticated;

-- Início da partida --------------------------------------------------------------------------

create function public.start_match(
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
    or not (p_hands -> p_starting_seat::integer) @> '[[6, 6]]'::jsonb then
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

create function public.start_next_round(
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
        and not (p_hands -> p_starting_seat::integer) @> '[[6, 6]]'::jsonb) then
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
