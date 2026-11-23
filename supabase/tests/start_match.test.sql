-- Teste de start_match() e start_next_round(). Roda tudo dentro de uma transação e desfaz
-- no fim, então pode ser executado no projeto da nuvem sem deixar dados:
--
--   psql "$DATABASE_URL" -f supabase/tests/start_match.test.sql
--
-- (ou cole no SQL Editor do Supabase). Qualquer falha interrompe com uma exceção.

begin;

-- Dados de teste (como postgres, que ignora o RLS) -----------------------------------------
-- A (anfitrião), B, C e D estão prontos na mesa em espera.

insert into auth.users (id, aud, role, is_anonymous)
values
  ('00000000-0000-4000-a000-00000000000a', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-a000-00000000000b', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-a000-00000000000c', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-a000-00000000000d', 'authenticated', 'authenticated', true);

insert into public.rooms (id, code, host_id, visibility)
values ('00000000-0000-4000-b000-000000000001', 'TESTE2',
        '00000000-0000-4000-a000-00000000000a', 'private');

insert into public.room_players (room_id, user_id, seat, is_ready)
values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000a', 0, true),
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000b', 1, true),
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000c', 2, true),
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000d', 3, false);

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
  v_round2 uuid;
begin
  -- Validação da distribuição.
  if private.is_valid_deal(v_hands) is not true then
    raise exception 'a distribuição em ordem deveria ser válida';
  end if;
  if private.is_valid_deal(jsonb_set(v_hands, '{0,1}', '[0,0]')) then
    raise exception 'peça repetida deveria invalidar a distribuição';
  end if;
  if private.is_valid_deal(jsonb_set(v_hands, '{0,1}', '[1,0]')) then
    raise exception 'peça não normalizada deveria invalidar a distribuição';
  end if;
  if private.is_valid_deal(v_hands - 3) then
    raise exception 'três mãos deveriam invalidar a distribuição';
  end if;
  if private.is_valid_deal('[
    [[0,0],[1,1],[2,2],[3,3],[4,4],[5,5],[0,1]],
    [[0,2],[0,3],[0,4],[0,5],[0,6],[1,2],[1,3]],
    [[1,4],[1,5],[1,6],[2,3],[2,4],[2,5],[2,6]],
    [[3,4],[3,5],[3,6],[4,5],[4,6],[5,6],[6,6]]
  ]'::jsonb) then
    raise exception 'seis buchas na mesma mão deveriam invalidar a distribuição';
  end if;

  -- Mesa não pronta.
  select s.status into v_status from public.start_match(v_room, v_host, v_hands, 3::smallint) s;
  if v_status <> 'not_ready' then
    raise exception 'com um jogador não pronto deveria dar not_ready, deu %', v_status;
  end if;
  update public.room_players set is_ready = true where room_id = v_room;

  -- Só o anfitrião começa.
  select s.status into v_status
  from public.start_match(v_room, '00000000-0000-4000-a000-00000000000b', v_hands, 3::smallint) s;
  if v_status <> 'not_host' then
    raise exception 'quem não é anfitrião deveria receber not_host, deu %', v_status;
  end if;

  -- Distribuição inválida ou lugar inicial errado.
  select s.status into v_status
  from public.start_match(v_room, v_host, jsonb_set(v_hands, '{0,1}', '[0,0]'), 3::smallint) s;
  if v_status <> 'invalid_deal' then
    raise exception 'distribuição inválida deveria dar invalid_deal, deu %', v_status;
  end if;
  select s.status into v_status from public.start_match(v_room, v_host, v_hands, 0::smallint) s;
  if v_status <> 'invalid_deal' then
    raise exception 'quem não tem o 6|6 não pode começar, deu %', v_status;
  end if;

  -- Início válido.
  select s.status, s.match_id, s.round_id into v_status, v_match, v_round
  from public.start_match(v_room, v_host, v_hands, 3::smallint) s;
  if v_status <> 'started' or v_match is null or v_round is null then
    raise exception 'deveria começar a partida, deu %', v_status;
  end if;

  if (select status from public.rooms where id = v_room) <> 'playing' then
    raise exception 'a mesa deveria estar em playing';
  end if;
  if (select count(*) from public.hands where round_id = v_round) <> 4
    or exists (select 1 from public.hands where round_id = v_round and jsonb_array_length(tiles) <> 7) then
    raise exception 'cada um dos 4 jogadores deveria ter 7 peças';
  end if;
  if exists (
    select 1
    from public.hands h
    join public.room_players rp on rp.room_id = v_room and rp.user_id = h.user_id
    where h.round_id = v_round and (rp.seat <> h.seat or h.tiles <> v_hands -> h.seat::integer)
  ) then
    raise exception 'cada mão deveria ir para o jogador do lugar certo';
  end if;
  if (select row(number, starting_seat, current_seat, tile_counts, board)
      from public.rounds where id = v_round)
    is distinct from row(1::smallint, 3::smallint, 3::smallint, '{7,7,7,7}'::smallint[],
                         '{"tiles": [], "openingTile": [6, 6]}'::jsonb) then
    raise exception 'a primeira rodada deveria começar com o lugar 3 e o 6|6 obrigatório';
  end if;

  -- Iniciar de novo não cria outra partida.
  select s.status into v_status from public.start_match(v_room, v_host, v_hands, 3::smallint) s;
  if v_status <> 'not_waiting' or (select count(*) from public.matches where room_id = v_room) <> 1 then
    raise exception 'o segundo início deveria dar not_waiting sem criar partida, deu %', v_status;
  end if;

  -- Próxima rodada: só depois de a atual acabar.
  select s.status into v_status from public.start_next_round(v_match, v_hands, 3::smallint) s;
  if v_status <> 'round_in_progress' then
    raise exception 'com a rodada em andamento deveria dar round_in_progress, deu %', v_status;
  end if;

  -- O lugar 1 bateu: ele sai na próxima, com qualquer peça.
  update public.rounds
    set status = 'finished', end_reason = 'domino', winner_team = 1, winner_seat = 1,
        points = 1, finished_at = now()
    where id = v_round;

  select s.status into v_status from public.start_next_round(v_match, v_hands, 3::smallint) s;
  if v_status <> 'invalid_deal' then
    raise exception 'só quem venceu a rodada pode começar a próxima, deu %', v_status;
  end if;

  select s.status, s.round_id into v_status, v_round2
  from public.start_next_round(v_match, v_hands, 1::smallint) s;
  if v_status <> 'started'
    or (select row(number, starting_seat, current_seat, board) from public.rounds where id = v_round2)
      is distinct from row(2::smallint, 1::smallint, 1::smallint,
                           '{"tiles": [], "openingTile": null}'::jsonb) then
    raise exception 'a segunda rodada deveria começar com o lugar 1 e saída livre, deu %', v_status;
  end if;

  select s.status into v_status from public.start_next_round(v_match, v_hands, 1::smallint) s;
  if v_status <> 'round_in_progress'
    or (select count(*) from public.rounds where match_id = v_match) <> 2 then
    raise exception 'chamar de novo não deveria criar outra rodada, deu %', v_status;
  end if;

  -- Trancado empatado: volta a sair quem tem o 6|6, com ele.
  update public.rounds
    set status = 'finished', end_reason = 'blocked', finished_at = now()
    where id = v_round2;

  select s.status into v_status from public.start_next_round(v_match, v_hands, 1::smallint) s;
  if v_status <> 'invalid_deal' then
    raise exception 'depois do empate só quem tem o 6|6 começa, deu %', v_status;
  end if;
  select s.status into v_status from public.start_next_round(v_match, v_hands, 3::smallint) s;
  if v_status <> 'started'
    or (select board from public.rounds where match_id = v_match and number = 3)
      <> '{"tiles": [], "openingTile": [6, 6]}'::jsonb then
    raise exception 'depois do empate a saída deveria ser com o 6|6, deu %', v_status;
  end if;

  -- O vencedor tem de ser da dupla vencedora.
  begin
    update public.rounds set winner_team = 0, winner_seat = 1 where id = v_round;
    raise exception 'winner_seat de outra dupla deveria ser recusado';
  exception when check_violation then null;
  end;
end;
$$;

-- Jogador B lê só a própria mão ------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "00000000-0000-4000-a000-00000000000b", "role": "authenticated"}', true);

do $$
begin
  if exists (select 1 from public.hands where user_id <> '00000000-0000-4000-a000-00000000000b')
    or (select count(*) from public.hands) <> 3 then
    raise exception 'B deveria ler só as próprias mãos (uma por rodada)';
  end if;
  if (select count(*) from public.rounds) <> 3 then
    raise exception 'B deveria ver as rodadas da própria mesa';
  end if;

  begin
    perform public.start_match('00000000-0000-4000-b000-000000000001',
      '00000000-0000-4000-a000-00000000000b', '[]'::jsonb, 0::smallint);
    raise exception 'authenticated conseguiu chamar start_match';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.start_next_round(gen_random_uuid(), '[]'::jsonb, 0::smallint);
    raise exception 'authenticated conseguiu chamar start_next_round';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
select 'ok: início da partida' as result;

rollback;
