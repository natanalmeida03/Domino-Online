-- Saída livre: depois de uma batida, qualquer um dos dois da dupla vencedora pode sair.
--
-- start_next_round() continua pondo a vez (current_seat) em quem bateu: é por ele que o
-- tempo da vez corre e é ele que sai se o tempo acabar (e, se a dupla for só de bots, é o
-- bot que bateu que sai). Na primeira rodada e depois de um trancado nada muda: sai só quem
-- tem o 6|6.
--
-- record_moves() passa a aceitar a primeira jogada da rodada também do parceiro de
-- current_seat quando a mesa está vazia e sem peça obrigatória, e grava em starting_seat
-- quem de fato abriu. Se os dois jogarem ao mesmo tempo, a rodada travada e a checagem de
-- move_count fazem só a primeira entrar; a outra recebe 'conflict'.

create or replace function public.record_moves(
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
  v_first_seat smallint;
  v_open_start boolean;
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

  -- Saída livre: a mesa vazia e sem peça obrigatória (a rodada depois de uma batida).
  -- Quem bateu (current_seat) ou o parceiro dele pode sair; o primeiro que gravar abre a
  -- rodada, e a jogada do outro, ao mesmo tempo, esbarra na trava e na versão acima.
  v_open_start := v_round.move_count = 0
    and jsonb_array_length(coalesce(v_round.board -> 'tiles', '[]'::jsonb)) = 0
    and coalesce(v_round.board -> 'openingTile', 'null'::jsonb) = 'null'::jsonb;

  -- Conferência mínima do que a Server Function mandou.
  if jsonb_typeof(p_moves) is distinct from 'array'
    or jsonb_array_length(p_moves) = 0 then
    return query select 'invalid'::text, false, false;
    return;
  end if;

  v_first_seat := (p_moves -> 0 ->> 'seat')::smallint;

  if v_first_seat is null
    or (v_first_seat <> v_round.current_seat
        and not (v_open_start and v_first_seat = (v_round.current_seat + 2) % 4))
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
        -- Na saída livre, quem abriu pode ser o parceiro de quem estava na vez.
        starting_seat = case when v_open_start then v_first_seat else starting_seat end,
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
  'Grava jogadas já validadas, com a rodada travada e checagem de versão; encerra rodada e partida. Na saída livre aceita quem bateu ou o parceiro.';
