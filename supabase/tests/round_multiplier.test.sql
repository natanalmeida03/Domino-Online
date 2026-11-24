-- Teste do valor acumulado da rodada (rounds.multiplier) em start_next_round() e
-- record_moves(). Roda tudo dentro de uma transação e desfaz no fim, então pode ser
-- executado no projeto da nuvem sem deixar dados:
--
--   psql "$DATABASE_URL" -f supabase/tests/round_multiplier.test.sql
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
values ('00000000-0000-4000-b000-000000000001', 'TESTE9',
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
  v_moves integer;
begin
  select s.status, s.match_id, s.round_id into v_status, v_match, v_round
  from public.start_match(v_room, v_host, v_hands, 3::smallint) s;
  if v_status <> 'started' then
    raise exception 'deveria começar a partida, deu %', v_status;
  end if;

  -- A primeira rodada vale 1x.
  if (select multiplier from public.rounds where id = v_round) <> 1 then
    raise exception 'a primeira rodada deveria valer 1x';
  end if;

  -- O trancado não pode ter vencedor nem pontos.
  begin
    update public.rounds
      set status = 'finished', end_reason = 'blocked', winner_team = 0, winner_seat = 0,
          points = 1, finished_at = now()
      where id = v_round;
    raise exception 'trancado com vencedor deveria ser recusado';
  exception when check_violation then null;
  end;

  -- Primeiro trancado: a próxima vale 2x e sai quem tem o 6|6.
  update public.rounds
    set status = 'finished', end_reason = 'blocked', finished_at = now()
    where id = v_round;

  select s.status into v_status from public.start_next_round(v_match, v_hands, 0::smallint) s;
  if v_status <> 'invalid_deal' then
    raise exception 'depois do trancado só quem tem o 6|6 começa, deu %', v_status;
  end if;

  select s.status, s.round_id into v_status, v_round
  from public.start_next_round(v_match, v_hands, 3::smallint) s;
  if v_status <> 'started'
    or (select row(number, multiplier, board) from public.rounds where id = v_round)
      is distinct from row(2::smallint, 2::smallint, '{"tiles": [], "openingTile": [6, 6]}'::jsonb) then
    raise exception 'a rodada depois do trancado deveria valer 2x e sair com o 6|6, deu %', v_status;
  end if;

  -- Segundo trancado seguido: a próxima vale 4x.
  update public.rounds
    set status = 'finished', end_reason = 'blocked', finished_at = now()
    where id = v_round;

  select s.status, s.round_id into v_status, v_round
  from public.start_next_round(v_match, v_hands, 3::smallint) s;
  if v_status <> 'started' or (select multiplier from public.rounds where id = v_round) <> 4 then
    raise exception 'dois trancados seguidos deveriam fazer a próxima valer 4x, deu %', v_status;
  end if;

  -- Batida de bucha nas duas pontas valendo 4x: 16 pontos, gravados por record_moves().
  select move_count into v_moves from public.rounds where id = v_round;
  select r.status into v_status
  from public.record_moves(
    v_round, v_moves,
    '[{"seat": 3, "type": "play", "tile": [6, 6], "side": "left"}]'::jsonb,
    '{"tiles": [[6, 6]], "openingTile": [6, 6]}'::jsonb,
    0::smallint,
    jsonb_set(v_hands, '{3}', '[]'::jsonb),
    jsonb_build_object(
      'reason', 'domino', 'domino_type', 'double_both_ends',
      'winner_team', 1, 'winner_seat', 3, 'points', 16,
      'match_score', jsonb_build_array(0, 16), 'match_winner', 1
    )
  ) r;
  if v_status <> 'ok'
    or (select points from public.rounds where id = v_round) <> 16
    or (select team1_score from public.matches where id = v_match) <> 16 then
    raise exception 'a batida valendo 4x deveria somar 16 pontos, deu %', v_status;
  end if;
end;
$$;

-- Depois de uma batida, a próxima volta a valer 1x ---------------------------------------
-- (partida nova na mesma mesa, que voltou para a espera)

do $$
declare
  v_hands jsonb := (select hands from deal);
  v_room uuid := '00000000-0000-4000-b000-000000000001';
  v_host uuid := '00000000-0000-4000-a000-00000000000a';
  v_status text;
  v_match uuid;
  v_round uuid;
begin
  update public.room_players set is_ready = true where room_id = v_room;

  select s.status, s.match_id, s.round_id into v_status, v_match, v_round
  from public.start_match(v_room, v_host, v_hands, 3::smallint) s;
  if v_status <> 'started' then
    raise exception 'deveria começar a revanche, deu %', v_status;
  end if;

  update public.rounds
    set status = 'finished', end_reason = 'blocked', finished_at = now()
    where id = v_round;
  select s.round_id into v_round from public.start_next_round(v_match, v_hands, 3::smallint) s;

  update public.rounds
    set status = 'finished', end_reason = 'domino', domino_type = 'simple',
        winner_team = 0, winner_seat = 0, points = 2, finished_at = now()
    where id = v_round;
  select s.status, s.round_id into v_status, v_round
  from public.start_next_round(v_match, v_hands, 0::smallint) s;
  if v_status <> 'started' or (select multiplier from public.rounds where id = v_round) <> 1 then
    raise exception 'depois da batida a rodada deveria voltar a valer 1x, deu %', v_status;
  end if;

  -- O valor nunca passa de 1024x.
  begin
    update public.rounds set multiplier = 2048 where id = v_round;
    raise exception 'multiplicador acima de 1024 deveria ser recusado';
  exception when check_violation then null;
  end;
end;
$$;

select 'ok: valor acumulado da rodada' as result;

rollback;
