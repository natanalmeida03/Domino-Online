-- Teste de touch_player(), forfeit_match() e cleanup_abandoned_rooms(). Roda tudo dentro de
-- uma transação e desfaz no fim, então pode ser executado no projeto da nuvem sem deixar dados:
--
--   psql "$DATABASE_URL" -f supabase/tests/abandon_and_cleanup.test.sql
--
-- (ou cole no SQL Editor do Supabase). Qualquer falha interrompe com uma exceção.
--
-- Dentro da transação now() é sempre o mesmo instante, então as datas "antigas" são gravadas
-- direto nas linhas.

begin;

-- Dados de teste (como postgres, que ignora o RLS) -----------------------------------------
-- Mesa em jogo com uma partida que começou há 10 minutos e a rodada 1 em andamento.

insert into auth.users (id, aud, role, is_anonymous, created_at, last_sign_in_at)
values
  ('00000000-0000-4000-a000-00000000002a', 'authenticated', 'authenticated', true, now(), now()),
  ('00000000-0000-4000-a000-00000000002b', 'authenticated', 'authenticated', true, now(), now()),
  ('00000000-0000-4000-a000-00000000002c', 'authenticated', 'authenticated', true, now(), now()),
  ('00000000-0000-4000-a000-00000000002d', 'authenticated', 'authenticated', true, now(), now()),
  -- Anônimo antigo e sem mesa: deve ser apagado na limpeza.
  ('00000000-0000-4000-a000-00000000002e', 'authenticated', 'authenticated', true,
   now() - interval '40 days', now() - interval '40 days'),
  -- Anônimo antigo, mas sentado numa mesa recente: fica.
  ('00000000-0000-4000-a000-00000000002f', 'authenticated', 'authenticated', true,
   now() - interval '40 days', now() - interval '40 days');

insert into public.rooms (id, code, host_id, visibility, status)
values ('00000000-0000-4000-b000-000000000021', 'TESTE4',
        '00000000-0000-4000-a000-00000000002a', 'private', 'playing');

insert into public.room_players (room_id, user_id, seat, is_ready, last_seen_at)
values
  ('00000000-0000-4000-b000-000000000021', '00000000-0000-4000-a000-00000000002a', 0, true, now()),
  ('00000000-0000-4000-b000-000000000021', '00000000-0000-4000-a000-00000000002b', 1, true,
   now() - interval '5 minutes'),
  ('00000000-0000-4000-b000-000000000021', '00000000-0000-4000-a000-00000000002c', 2, true, now()),
  ('00000000-0000-4000-b000-000000000021', '00000000-0000-4000-a000-00000000002d', 3, true,
   now() - interval '1 minute');

insert into public.matches (id, room_id, created_at)
values ('00000000-0000-4000-c000-000000000021', '00000000-0000-4000-b000-000000000021',
        now() - interval '10 minutes');

insert into public.rounds (id, match_id, number, starting_seat, current_seat, move_count)
values ('00000000-0000-4000-d000-000000000021', '00000000-0000-4000-c000-000000000021',
        1, 0, 1, 4);

do $$
declare
  v_room uuid := '00000000-0000-4000-b000-000000000021';
  v_match uuid := '00000000-0000-4000-c000-000000000021';
  v_round uuid := '00000000-0000-4000-d000-000000000021';
  v_status text;
  v_rooms integer;
  v_users integer;
  v_match_row public.matches%rowtype;
begin
  -- Sinal de vida --------------------------------------------------------------------------

  update public.room_players set last_seen_at = now() - interval '1 hour'
    where room_id = v_room and seat = 0;
  if not public.touch_player(v_room, '00000000-0000-4000-a000-00000000002a') then
    raise exception 'touch_player deveria achar o jogador sentado';
  end if;
  if (select last_seen_at from public.room_players where room_id = v_room and seat = 0) <> now() then
    raise exception 'touch_player deveria atualizar last_seen_at';
  end if;
  if public.touch_player(v_room, '00000000-0000-4000-a000-00000000002e') then
    raise exception 'touch_player não deveria aceitar quem não está na mesa';
  end if;

  -- W.O. por ausência ------------------------------------------------------------------------

  -- Sem sinal há 1 minuto: ainda não dá W.O. com limite de 3 minutos.
  v_status := public.forfeit_match(v_room, '00000000-0000-4000-a000-00000000002d', 180);
  if v_status <> 'not_absent' then
    raise exception 'jogador ausente há pouco deveria dar not_absent, deu %', v_status;
  end if;

  -- Quem não está na mesa.
  v_status := public.forfeit_match(v_room, '00000000-0000-4000-a000-00000000002e', 180);
  if v_status <> 'not_member' then
    raise exception 'quem não está na mesa deveria dar not_member, deu %', v_status;
  end if;

  -- O sinal de vida antigo da sala de espera não conta: vale o começo da partida.
  update public.matches set created_at = now() - interval '1 minute' where id = v_match;
  v_status := public.forfeit_match(v_room, '00000000-0000-4000-a000-00000000002b', 180);
  if v_status <> 'not_absent' then
    raise exception 'partida recém-começada deveria dar not_absent, deu %', v_status;
  end if;
  update public.matches set created_at = now() - interval '10 minutes' where id = v_match;

  -- Sem sinal há 5 minutos: a dupla 1 (lugar 1) perde por W.O.
  v_status := public.forfeit_match(v_room, '00000000-0000-4000-a000-00000000002b', 180);
  if v_status <> 'ok' then
    raise exception 'jogador ausente há 5 minutos deveria dar ok, deu %', v_status;
  end if;

  select * into v_match_row from public.matches where id = v_match;
  if v_match_row.status <> 'finished' or v_match_row.winner_team <> 0
    or v_match_row.forfeit_seat <> 1 or v_match_row.finished_at is null then
    raise exception 'partida deveria terminar por W.O. a favor da dupla 0: %', row_to_json(v_match_row);
  end if;
  if (select status from public.rooms where id = v_room) <> 'finished' then
    raise exception 'mesa deveria ser encerrada';
  end if;
  if (select move_count from public.rounds where id = v_round) <> 5 then
    raise exception 'versão da rodada deveria mudar para recusar jogadas atrasadas';
  end if;

  -- Partida já encerrada.
  v_status := public.forfeit_match(v_room, '00000000-0000-4000-a000-00000000002a', null);
  if v_status <> 'no_match' then
    raise exception 'partida encerrada deveria dar no_match, deu %', v_status;
  end if;

  -- Abandono pelo botão (sem tempo mínimo) -------------------------------------------------

  update public.rooms set status = 'playing' where id = v_room;
  insert into public.matches (id, room_id)
  values ('00000000-0000-4000-c000-000000000022', v_room);

  v_status := public.forfeit_match(v_room, '00000000-0000-4000-a000-00000000002c', null);
  select * into v_match_row from public.matches where id = '00000000-0000-4000-c000-000000000022';
  if v_status <> 'ok' or v_match_row.winner_team <> 1 or v_match_row.forfeit_seat <> 2 then
    raise exception 'abandono do lugar 2 deveria dar a vitória à dupla 1: % %',
      v_status, row_to_json(v_match_row);
  end if;

  -- Limpeza ----------------------------------------------------------------------------------

  -- Mesa encerrada agora: fica. Outra mesa, recente, com o anônimo antigo sentado.
  insert into public.rooms (id, code, host_id, visibility, status)
  values ('00000000-0000-4000-b000-000000000022', 'TESTE5',
          '00000000-0000-4000-a000-00000000002f', 'private', 'waiting');
  insert into public.room_players (room_id, user_id, seat)
  values ('00000000-0000-4000-b000-000000000022', '00000000-0000-4000-a000-00000000002f', 0);

  select c.rooms_deleted, c.users_deleted into v_rooms, v_users
  from public.cleanup_abandoned_rooms() c;
  if exists (select 1 from auth.users where id = '00000000-0000-4000-a000-00000000002e') then
    raise exception 'anônimo antigo sem mesa deveria ser apagado';
  end if;
  if not exists (select 1 from auth.users where id = '00000000-0000-4000-a000-00000000002f') then
    raise exception 'anônimo sentado numa mesa não deveria ser apagado';
  end if;
  if not exists (select 1 from public.rooms where id = v_room) then
    raise exception 'mesa encerrada há pouco não deveria ser apagada';
  end if;

  -- Mesa encerrada há 2 dias e mesa em jogo parada há 3 horas: apagadas, com tudo dentro.
  update public.rooms set last_activity_at = now() - interval '2 days' where id = v_room;
  update public.rooms set status = 'playing', last_activity_at = now() - interval '3 hours'
    where id = '00000000-0000-4000-b000-000000000022';

  select c.rooms_deleted into v_rooms from public.cleanup_abandoned_rooms() c;
  if exists (select 1 from public.rooms where id in (v_room, '00000000-0000-4000-b000-000000000022')) then
    raise exception 'mesas abandonadas deveriam ser apagadas';
  end if;
  if exists (select 1 from public.matches where room_id = v_room) then
    raise exception 'partidas das mesas apagadas deveriam ir junto';
  end if;

  -- O anônimo antigo agora está sem mesa: sai na próxima limpeza.
  perform public.cleanup_abandoned_rooms();
  if exists (select 1 from auth.users where id = '00000000-0000-4000-a000-00000000002f') then
    raise exception 'anônimo antigo que ficou sem mesa deveria ser apagado';
  end if;
  if not exists (select 1 from auth.users where id = '00000000-0000-4000-a000-00000000002a') then
    raise exception 'anônimo recente não deveria ser apagado';
  end if;

  -- Agendamento e permissões -----------------------------------------------------------------

  if not exists (select 1 from cron.job where jobname = 'limpeza-de-mesas') then
    raise exception 'a limpeza deveria estar agendada no pg_cron';
  end if;

  if has_function_privilege('authenticated', 'public.forfeit_match(uuid, uuid, integer)', 'execute')
    or has_function_privilege('authenticated', 'public.touch_player(uuid, uuid)', 'execute')
    or has_function_privilege('authenticated', 'public.cleanup_abandoned_rooms()', 'execute') then
    raise exception 'authenticated não deveria executar as funções de abandono e limpeza';
  end if;

  raise notice 'abandon_and_cleanup: todos os testes passaram';
end;
$$;

rollback;
