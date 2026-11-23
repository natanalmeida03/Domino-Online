-- Jogadas, fim de rodada e fim de partida.
--
-- As Server Functions validam cada jogada com a lógica pura de src/lib/game (vez, peça na
-- mão, encaixe, passe só sem jogada possível), calculam os passes automáticos que vêm
-- depois e, se a rodada acabou, a pontuação e o placar. record_moves() grava tudo em uma
-- transação só, com a rodada travada:
--
-- - rounds.move_count é a versão da rodada. A Server Function manda a versão que leu; se
--   outra jogada entrou antes, a função devolve 'conflict' e não grava nada. Assim, duas
--   requisições ao mesmo tempo nunca geram duas jogadas.
-- - rounds.turn_started_at marca o início da vez. No tempo esgotado, a função confere com
--   o relógio do banco se o tempo da vez já passou.
-- - No fim da rodada grava o motivo, o tipo da batida, os pontos, quem venceu e as peças
--   que sobraram em cada mão (rounds.final_hands, visível para a mesa toda). Atualiza o
--   placar da partida e, se uma dupla chegou ao target_score, encerra a partida e devolve a
--   mesa para 'waiting', com todos "não prontos", para a revanche.
--
-- Só o service_role executa.

create type public.domino_type as enum ('simple', 'double', 'both_ends', 'double_both_ends');

alter table public.rounds
  add column move_count integer not null default 0
    constraint rounds_move_count_positive check (move_count >= 0),
  add column turn_started_at timestamptz not null default now(),
  add column domino_type public.domino_type,
  add column final_hands jsonb,
  add constraint rounds_domino_type_only_on_domino
    check (domino_type is null or end_reason = 'domino');

comment on column public.rounds.move_count is
  'Jogadas e passes gravados na rodada. Serve de versão contra jogadas simultâneas.';
comment on column public.rounds.turn_started_at is 'Quando começou a vez de current_seat.';
comment on column public.rounds.domino_type is
  'Tipo da batida: simples, de bucha, nas duas pontas ou de bucha nas duas pontas.';
comment on column public.rounds.final_hands is
  'Peças que sobraram em cada mão no fim da rodada (posição 0 = lugar 0).';

create function public.record_moves(
  p_round_id uuid,
  p_expected_move_count integer,
  p_moves jsonb,
  p_board jsonb,
  p_current_seat smallint,
  p_hands jsonb,
  p_result jsonb default null,
  p_timeout_seconds integer default null
)
returns table (status text, round_finished boolean, match_finished boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_round public.rounds%rowtype;
  v_match public.matches%rowtype;
  v_move jsonb;
  v_seat integer;
  v_match_winner smallint;
begin
  -- Trava a rodada: uma segunda jogada espera esta terminar e encontra a versão nova.
  select r.* into v_round
  from public.rounds r
  where r.id = p_round_id
  for update;

  if not found then
    return query select 'not_found'::text, false, false;
    return;
  end if;

  if v_round.status <> 'playing' then
    return query select 'round_over'::text, false, false;
    return;
  end if;

  if v_round.move_count <> p_expected_move_count then
    return query select 'conflict'::text, false, false;
    return;
  end if;

  if p_timeout_seconds is not null
    and now() < v_round.turn_started_at + make_interval(secs => p_timeout_seconds) then
    return query select 'not_expired'::text, false, false;
    return;
  end if;

  -- Conferência mínima do que a Server Function mandou.
  if jsonb_typeof(p_moves) is distinct from 'array'
    or jsonb_array_length(p_moves) = 0
    or (p_moves -> 0 ->> 'seat')::smallint <> v_round.current_seat
    or jsonb_typeof(p_hands) is distinct from 'array'
    or jsonb_array_length(p_hands) <> 4
    or p_current_seat not between 0 and 3 then
    return query select 'invalid'::text, false, false;
    return;
  end if;

  for v_move in select value from jsonb_array_elements(p_moves) loop
    insert into public.moves (round_id, seat, type, tile, side)
    values (
      p_round_id,
      (v_move ->> 'seat')::smallint,
      (v_move ->> 'type')::public.move_type,
      case when v_move -> 'tile' = 'null'::jsonb then null else v_move -> 'tile' end,
      (v_move ->> 'side')::public.board_side
    );
  end loop;

  -- Só as mãos que mudaram (o trigger atualiza rounds.tile_counts).
  for v_seat in 0..3 loop
    update public.hands h
      set tiles = p_hands -> v_seat
      where h.round_id = p_round_id
        and h.seat = v_seat
        and h.tiles is distinct from p_hands -> v_seat;
  end loop;

  update public.rounds
    set board = p_board,
        current_seat = p_current_seat,
        move_count = move_count + jsonb_array_length(p_moves),
        turn_started_at = now()
    where id = p_round_id;

  if p_result is null then
    return query select 'ok'::text, false, false;
    return;
  end if;

  -- Fim da rodada --------------------------------------------------------------------------

  update public.rounds
    set status = 'finished',
        end_reason = (p_result ->> 'reason')::public.round_end_reason,
        domino_type = (p_result ->> 'domino_type')::public.domino_type,
        winner_team = (p_result ->> 'winner_team')::smallint,
        winner_seat = (p_result ->> 'winner_seat')::smallint,
        points = (p_result ->> 'points')::smallint,
        final_hands = p_hands,
        finished_at = now()
    where id = p_round_id;

  select m.* into v_match
  from public.matches m
  where m.id = v_round.match_id
  for update;

  v_match_winner := (p_result ->> 'match_winner')::smallint;

  update public.matches
    set team0_score = (p_result -> 'match_score' ->> 0)::smallint,
        team1_score = (p_result -> 'match_score' ->> 1)::smallint,
        status = case when v_match_winner is null then 'playing' else 'finished' end::public.match_status,
        winner_team = v_match_winner,
        finished_at = case when v_match_winner is null then null else now() end
    where id = v_match.id;

  if v_match_winner is null then
    update public.rooms set last_activity_at = now() where id = v_match.room_id;
    return query select 'ok'::text, true, false;
    return;
  end if;

  -- Fim da partida: a mesa volta para a espera, para a revanche com as mesmas duplas.
  update public.room_players
    set is_ready = false
    where room_id = v_match.room_id
      and left_at is null;

  update public.rooms
    set status = 'waiting', last_activity_at = now()
    where id = v_match.room_id;

  return query select 'ok'::text, true, true;
end;
$$;

comment on function public.record_moves(uuid, integer, jsonb, jsonb, smallint, jsonb, jsonb, integer) is
  'Grava jogadas já validadas, com a rodada travada e checagem de versão; encerra rodada e partida.';

revoke execute on function public.record_moves(uuid, integer, jsonb, jsonb, smallint, jsonb, jsonb, integer)
  from public, anon, authenticated;
grant execute on function public.record_moves(uuid, integer, jsonb, jsonb, smallint, jsonb, jsonb, integer)
  to service_role;
