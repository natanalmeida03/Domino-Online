-- Teste da saída livre: depois de uma batida, quem bateu ou o parceiro dele pode sair.
-- Roda tudo dentro de uma transação e desfaz no fim, então pode ser executado no projeto
-- da nuvem sem deixar dados:
--
--   psql "$DATABASE_URL" -f supabase/tests/open_start.test.sql
--
-- (ou cole no SQL Editor do Supabase). Qualquer falha interrompe com uma exceção.

begin;

-- Dados de teste (como postgres, que ignora o RLS) -----------------------------------------

insert into auth.users (id, aud, role, is_anonymous)
values
  ('00000000-0000-4000-a000-00000000000a', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-a000-00000000000b', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-a000-00000000000c', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-a000-00000000000d', 'authenticated', 'authenticated', true);

insert into public.rooms (id, code, host_id, visibility, target_score)
values ('00000000-0000-4000-b000-000000000001', 'TESTE8',
        '00000000-0000-4000-a000-00000000000a', 'private', 12);

insert into public.room_players (room_id, user_id, seat, is_ready)
values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000a', 0, true),
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000b', 1, true),
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000c', 2, true),
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000d', 3, true);

-- Distribuição em ordem: o 6|6 fica com o lugar 3.
create temporary table deal on commit drop as
select '[
  [[0,0],[0,1],[0,2],[0,3],[0,4],[0,5],[0,6]],
  [[1,1],[1,2],[1,3],[1,4],[1,5],[1,6],[2,2]],
  [[2,3],[2,4],[2,5],[2,6],[3,3],[3,4],[3,5]],
  [[3,6],[4,4],[4,5],[4,6],[5,5],[5,6],[6,6]]
]'::jsonb as hands;

do $$
declare
  v_hands jsonb := (select hands from deal);
  v_room uuid := '00000000-0000-4000-b000-000000000001';
  v_host uuid := '00000000-0000-4000-a000-00000000000a';
  v_status text;
  v_match uuid;
  v_round uuid;
begin
  select s.status, s.match_id, s.round_id into v_status, v_match, v_round
  from public.start_match(v_room, v_host, v_hands, 3::smallint) s;
  if v_status <> 'started' then
    raise exception 'deveria começar a partida, deu %', v_status;
  end if;

  -- Na primeira rodada (saída com o 6|6), o parceiro de quem está na vez não sai.
  select r.status into v_status
  from public.record_moves(
    v_round, 0,
    '[{"seat": 1, "type": "play", "tile": [1, 1], "side": "left"}]'::jsonb,
    '{"tiles": [[1, 1]], "openingTile": [6, 6]}'::jsonb,
    2::smallint, v_hands
  ) r;
  if v_status <> 'invalid' then
    raise exception 'na saída com o 6|6 só quem tem a peça joga, deu %', v_status;
  end if;

  -- O lugar 2 bateu: na próxima, a vez começa nele.
  update public.rounds
    set status = 'finished', end_reason = 'domino', domino_type = 'simple',
        winner_team = 0, winner_seat = 2, points = 1, finished_at = now()
    where id = v_round;

  select s.status, s.round_id into v_status, v_round
  from public.start_next_round(v_match, v_hands, 2::smallint) s;
  if v_status <> 'started' or (select current_seat from public.rounds where id = v_round) <> 2 then
    raise exception 'a próxima rodada deveria começar na vez de quem bateu, deu %', v_status;
  end if;

  -- Adversário não sai.
  select r.status into v_status
  from public.record_moves(
    v_round, 0,
    '[{"seat": 1, "type": "play", "tile": [1, 1], "side": "left"}]'::jsonb,
    '{"tiles": [[1, 1]], "openingTile": null}'::jsonb,
    2::smallint, v_hands
  ) r;
  if v_status <> 'invalid' then
    raise exception 'adversário não pode sair, deu %', v_status;
  end if;

  -- O parceiro de quem bateu (lugar 0) sai e vira quem abriu a rodada.
  select r.status into v_status
  from public.record_moves(
    v_round, 0,
    '[{"seat": 0, "type": "play", "tile": [0, 0], "side": "left"}]'::jsonb,
    '{"tiles": [[0, 0]], "openingTile": null}'::jsonb,
    1::smallint,
    jsonb_set(v_hands, '{0}', '[[0,1],[0,2],[0,3],[0,4],[0,5],[0,6]]'::jsonb)
  ) r;
  if v_status <> 'ok'
    or (select row(starting_seat, current_seat, move_count) from public.rounds where id = v_round)
      is distinct from row(0::smallint, 1::smallint, 1) then
    raise exception 'o parceiro de quem bateu deveria poder sair, deu %', v_status;
  end if;

  -- Quem bateu, jogando ao mesmo tempo com a versão antiga, esbarra na versão.
  select r.status into v_status
  from public.record_moves(
    v_round, 0,
    '[{"seat": 2, "type": "play", "tile": [2, 3], "side": "left"}]'::jsonb,
    '{"tiles": [[2, 3]], "openingTile": null}'::jsonb,
    3::smallint, v_hands
  ) r;
  if v_status <> 'conflict' then
    raise exception 'a segunda saída deveria dar conflito, deu %', v_status;
  end if;

  -- Depois da saída, o parceiro não joga mais fora da vez.
  select r.status into v_status
  from public.record_moves(
    v_round, 1,
    '[{"seat": 2, "type": "play", "tile": [0, 2], "side": "left"}]'::jsonb,
    '{"tiles": [[2, 0], [0, 0]], "openingTile": null}'::jsonb,
    3::smallint, v_hands
  ) r;
  if v_status <> 'invalid' then
    raise exception 'depois da saída só quem está na vez joga, deu %', v_status;
  end if;
end;
$$;

select 'ok: saída livre da dupla vencedora' as result;

rollback;
