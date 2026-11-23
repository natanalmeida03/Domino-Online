-- Teste de record_moves(). Roda tudo dentro de uma transação e desfaz no fim, então pode ser
-- executado no projeto da nuvem sem deixar dados:
--
--   psql "$DATABASE_URL" -f supabase/tests/record_moves.test.sql
--
-- (ou cole no SQL Editor do Supabase). Qualquer falha interrompe com uma exceção.

begin;

-- Dados de teste (como postgres, que ignora o RLS) -----------------------------------------
-- Mesa em jogo com placar alvo 2. Rodada 1 com o 6|6 na mesa e a vez do lugar 0.

insert into auth.users (id, aud, role, is_anonymous)
values
  ('00000000-0000-4000-a000-00000000001a', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-a000-00000000001b', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-a000-00000000001c', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-a000-00000000001d', 'authenticated', 'authenticated', true);

insert into public.rooms (id, code, host_id, visibility, status, target_score)
values ('00000000-0000-4000-b000-000000000011', 'TESTE3',
        '00000000-0000-4000-a000-00000000001a', 'private', 'playing', 2);

insert into public.room_players (room_id, user_id, seat, is_ready)
values
  ('00000000-0000-4000-b000-000000000011', '00000000-0000-4000-a000-00000000001a', 0, true),
  ('00000000-0000-4000-b000-000000000011', '00000000-0000-4000-a000-00000000001b', 1, true),
  ('00000000-0000-4000-b000-000000000011', '00000000-0000-4000-a000-00000000001c', 2, true),
  ('00000000-0000-4000-b000-000000000011', '00000000-0000-4000-a000-00000000001d', 3, true);

insert into public.matches (id, room_id)
values ('00000000-0000-4000-c000-000000000011', '00000000-0000-4000-b000-000000000011');

insert into public.rounds (id, match_id, number, starting_seat, current_seat, board, move_count)
values ('00000000-0000-4000-d000-000000000011', '00000000-0000-4000-c000-000000000011',
        1, 3, 0, '{"tiles": [[6, 6]], "openingTile": null}', 1);

insert into public.hands (round_id, seat, user_id, tiles)
values
  ('00000000-0000-4000-d000-000000000011', 0, '00000000-0000-4000-a000-00000000001a', '[[1, 6], [2, 3]]'),
  ('00000000-0000-4000-d000-000000000011', 1, '00000000-0000-4000-a000-00000000001b', '[[0, 0]]'),
  ('00000000-0000-4000-d000-000000000011', 2, '00000000-0000-4000-a000-00000000001c', '[[1, 2]]'),
  ('00000000-0000-4000-d000-000000000011', 3, '00000000-0000-4000-a000-00000000001d', '[[4, 4], [5, 5]]');

do $$
declare
  v_round uuid := '00000000-0000-4000-d000-000000000011';
  v_match uuid := '00000000-0000-4000-c000-000000000011';
  v_room uuid := '00000000-0000-4000-b000-000000000011';
  v_status text;
  v_round_finished boolean;
  v_match_finished boolean;
  v_row public.rounds%rowtype;
  -- Lugar 0 joga o 1|6 à esquerda e o lugar 1 passa automaticamente.
  v_moves jsonb := '[{"seat": 0, "type": "play", "tile": [1, 6], "side": "left"},
                     {"seat": 1, "type": "pass", "tile": null, "side": null}]';
  v_board jsonb := '{"tiles": [[1, 6], [6, 6]], "openingTile": null}';
  v_hands jsonb := '[[[2, 3]], [[0, 0]], [[1, 2]], [[4, 4], [5, 5]]]';
begin
  -- Versão desatualizada: outra jogada entrou antes.
  select r.status into v_status
  from public.record_moves(v_round, 0, v_moves, v_board, 2::smallint, v_hands) r;
  if v_status <> 'conflict' then
    raise exception 'versão antiga deveria dar conflict, deu %', v_status;
  end if;

  -- Tempo da vez ainda não acabou (pelo relógio do banco).
  select r.status into v_status
  from public.record_moves(v_round, 1, v_moves, v_board, 2::smallint, v_hands, null, 30) r;
  if v_status <> 'not_expired' then
    raise exception 'tempo não esgotado deveria dar not_expired, deu %', v_status;
  end if;

  -- Primeira jogada de quem não está na vez.
  select r.status into v_status
  from public.record_moves(
    v_round, 1, '[{"seat": 1, "type": "pass", "tile": null, "side": null}]',
    v_board, 2::smallint, v_hands
  ) r;
  if v_status <> 'invalid' then
    raise exception 'jogada fora da vez deveria dar invalid, deu %', v_status;
  end if;

  if (select count(*) from public.moves where round_id = v_round) <> 0 then
    raise exception 'pedidos recusados não deveriam gravar jogadas';
  end if;

  -- Com o tempo esgotado, a jogada é gravada.
  update public.rounds set turn_started_at = now() - interval '31 seconds' where id = v_round;

  select r.status, r.round_finished into v_status, v_round_finished
  from public.record_moves(v_round, 1, v_moves, v_board, 2::smallint, v_hands, null, 30) r;
  if v_status <> 'ok' or v_round_finished then
    raise exception 'jogada válida deveria dar ok sem encerrar, deu % %', v_status, v_round_finished;
  end if;

  select * into v_row from public.rounds where id = v_round;
  if v_row.move_count <> 3 or v_row.current_seat <> 2 or v_row.board <> v_board
    or v_row.tile_counts <> '{1,1,1,2}' or v_row.turn_started_at <> now() then
    raise exception 'rodada não foi atualizada: %', row_to_json(v_row);
  end if;
  if (select count(*) from public.moves where round_id = v_round) <> 2
    or not exists (select 1 from public.moves where round_id = v_round and seat = 1 and type = 'pass') then
    raise exception 'deveria gravar a jogada e o passe automático';
  end if;

  -- A mesma versão de novo (pedido simultâneo) não gera outra jogada.
  select r.status into v_status
  from public.record_moves(v_round, 1, v_moves, v_board, 2::smallint, v_hands) r;
  if v_status <> 'conflict' then
    raise exception 'pedido repetido deveria dar conflict, deu %', v_status;
  end if;

  -- Lugar 2 bate com o 1|2 e a dupla 0 chega ao placar alvo.
  select r.status, r.round_finished, r.match_finished
    into v_status, v_round_finished, v_match_finished
  from public.record_moves(
    v_round, 3,
    '[{"seat": 2, "type": "play", "tile": [1, 2], "side": "left"}]',
    '{"tiles": [[2, 1], [1, 6], [6, 6]], "openingTile": null}',
    3::smallint,
    '[[[2, 3]], [[0, 0]], [], [[4, 4], [5, 5]]]',
    '{"reason": "domino", "domino_type": "simple", "winner_team": 0, "winner_seat": 2,
      "points": 1, "match_score": [2, 0], "match_winner": 0}'
  ) r;
  if v_status <> 'ok' or not v_round_finished or not v_match_finished then
    raise exception 'batida final deveria encerrar rodada e partida: % % %',
      v_status, v_round_finished, v_match_finished;
  end if;

  select * into v_row from public.rounds where id = v_round;
  if v_row.status <> 'finished' or v_row.end_reason <> 'domino' or v_row.domino_type <> 'simple'
    or v_row.winner_team <> 0 or v_row.winner_seat <> 2 or v_row.points <> 1
    or v_row.final_hands <> '[[[2, 3]], [[0, 0]], [], [[4, 4], [5, 5]]]'::jsonb
    or v_row.finished_at is null then
    raise exception 'fim da rodada não foi gravado: %', row_to_json(v_row);
  end if;

  if not exists (
    select 1 from public.matches
    where id = v_match and status = 'finished' and winner_team = 0
      and team0_score = 2 and team1_score = 0 and finished_at is not null
  ) then
    raise exception 'partida deveria terminar com a dupla 0 vencedora';
  end if;

  if (select status from public.rooms where id = v_room) <> 'waiting' then
    raise exception 'mesa deveria voltar para a espera';
  end if;
  if exists (select 1 from public.room_players where room_id = v_room and is_ready) then
    raise exception 'todos deveriam ficar "não prontos" para a revanche';
  end if;

  -- Rodada encerrada não aceita mais jogadas.
  select r.status into v_status
  from public.record_moves(v_round, 4, v_moves, v_board, 2::smallint, v_hands) r;
  if v_status <> 'round_over' then
    raise exception 'rodada encerrada deveria dar round_over, deu %', v_status;
  end if;

  -- Clientes não executam a função.
  if has_function_privilege(
    'authenticated',
    'public.record_moves(uuid, integer, jsonb, jsonb, smallint, jsonb, jsonb, integer)',
    'execute'
  ) then
    raise exception 'authenticated não deveria executar record_moves';
  end if;

  raise notice 'record_moves: todos os testes passaram';
end;
$$;

rollback;
