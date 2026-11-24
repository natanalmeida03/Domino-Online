-- Teste de cancel_match(). Roda tudo dentro de uma transação e desfaz no fim, então pode ser
-- executado no projeto da nuvem sem deixar dados:
--
--   psql "$DATABASE_URL" -f supabase/tests/cancel_match.test.sql
--
-- (ou cole no SQL Editor do Supabase). Qualquer falha interrompe com uma exceção.

begin;

-- Dados de teste (como postgres, que ignora o RLS) -----------------------------------------
-- Mesa em jogo: anfitrião no lugar 0, três pessoas prontas e um bot no lugar 3.

insert into auth.users (id, aud, role, is_anonymous, created_at, last_sign_in_at)
values
  ('00000000-0000-4000-a000-00000000003a', 'authenticated', 'authenticated', true, now(), now()),
  ('00000000-0000-4000-a000-00000000003b', 'authenticated', 'authenticated', true, now(), now()),
  ('00000000-0000-4000-a000-00000000003c', 'authenticated', 'authenticated', true, now(), now()),
  ('00000000-0000-4000-a000-00000000003e', 'authenticated', 'authenticated', true, now(), now());

insert into public.rooms (id, code, host_id, visibility, status, target_score, turn_time)
values ('00000000-0000-4000-b000-000000000031', 'TESTE6',
        '00000000-0000-4000-a000-00000000003a', 'private', 'playing', 6, 60);

insert into public.room_players (room_id, user_id, seat, is_ready, bot_level, bot_name)
values
  ('00000000-0000-4000-b000-000000000031', '00000000-0000-4000-a000-00000000003a', 0, true, null, null),
  ('00000000-0000-4000-b000-000000000031', '00000000-0000-4000-a000-00000000003b', 1, true, null, null),
  ('00000000-0000-4000-b000-000000000031', '00000000-0000-4000-a000-00000000003c', 2, true, null, null),
  ('00000000-0000-4000-b000-000000000031', null, 3, true, 'easy', 'Bot Teste');

insert into public.matches (id, room_id, team0_score, team1_score)
values ('00000000-0000-4000-c000-000000000031', '00000000-0000-4000-b000-000000000031', 2, 1);

insert into public.rounds (id, match_id, number, starting_seat, current_seat, move_count)
values ('00000000-0000-4000-d000-000000000031', '00000000-0000-4000-c000-000000000031',
        2, 0, 1, 3);

do $$
declare
  v_room uuid := '00000000-0000-4000-b000-000000000031';
  v_match uuid := '00000000-0000-4000-c000-000000000031';
  v_round uuid := '00000000-0000-4000-d000-000000000031';
  v_host uuid := '00000000-0000-4000-a000-00000000003a';
  v_status text;
  v_match_row public.matches%rowtype;
  v_room_row public.rooms%rowtype;
begin
  -- Recusas -----------------------------------------------------------------------------------

  v_status := public.cancel_match(v_room, '00000000-0000-4000-a000-00000000003b', false);
  if v_status <> 'not_host' then
    raise exception 'jogador comum deveria dar not_host, deu %', v_status;
  end if;

  v_status := public.cancel_match(v_room, '00000000-0000-4000-a000-00000000003e', true);
  if v_status <> 'not_host' then
    raise exception 'quem não está na mesa deveria dar not_host, deu %', v_status;
  end if;

  v_status := public.cancel_match('00000000-0000-4000-b000-0000000000ff', v_host, false);
  if v_status <> 'not_found' then
    raise exception 'mesa inexistente deveria dar not_found, deu %', v_status;
  end if;

  if (select status from public.matches where id = v_match) <> 'playing' then
    raise exception 'recusas não deveriam mexer na partida';
  end if;

  -- Cancelar e voltar para a sala de espera ---------------------------------------------------

  v_status := public.cancel_match(v_room, v_host, false);
  if v_status <> 'waiting' then
    raise exception 'anfitrião deveria cancelar e voltar para a espera, deu %', v_status;
  end if;

  select * into v_match_row from public.matches where id = v_match;
  if v_match_row.status <> 'cancelled' or v_match_row.winner_team is not null
    or v_match_row.forfeit_seat is not null or v_match_row.finished_at is null then
    raise exception 'partida deveria ser cancelada sem vencedor nem W.O.: %', row_to_json(v_match_row);
  end if;

  select * into v_room_row from public.rooms where id = v_room;
  if v_room_row.status <> 'waiting' or v_room_row.host_id <> v_host
    or v_room_row.target_score <> 6 or v_room_row.turn_time <> 60 then
    raise exception 'mesa deveria voltar à espera com o mesmo anfitrião e regras: %', row_to_json(v_room_row);
  end if;

  if (select count(*) from public.room_players where room_id = v_room and left_at is null) <> 4 then
    raise exception 'os mesmos jogadores deveriam continuar na mesa';
  end if;
  if exists (
    select 1 from public.room_players
    where room_id = v_room and left_at is null and bot_level is null and is_ready
  ) then
    raise exception 'o "Estou pronto" das pessoas deveria ser zerado';
  end if;
  if not (select is_ready from public.room_players where room_id = v_room and seat = 3) then
    raise exception 'o bot deveria continuar pronto';
  end if;

  if (select move_count from public.rounds where id = v_round) <> 4 then
    raise exception 'versão da rodada deveria mudar para recusar jogadas atrasadas';
  end if;

  -- Sem partida em andamento.
  v_status := public.cancel_match(v_room, v_host, false);
  if v_status <> 'no_match' then
    raise exception 'sem partida em andamento deveria dar no_match, deu %', v_status;
  end if;

  -- Cancelar a partida e encerrar a mesa -------------------------------------------------------

  update public.rooms set status = 'playing' where id = v_room;
  insert into public.matches (id, room_id)
  values ('00000000-0000-4000-c000-000000000032', v_room);

  v_status := public.cancel_match(v_room, v_host, true);
  if v_status <> 'closed' then
    raise exception 'anfitrião deveria cancelar e encerrar a mesa, deu %', v_status;
  end if;
  if (select status from public.matches where id = '00000000-0000-4000-c000-000000000032') <> 'cancelled' then
    raise exception 'partida deveria ser cancelada';
  end if;
  if (select status from public.rooms where id = v_room) <> 'finished' then
    raise exception 'mesa deveria ser encerrada';
  end if;

  -- Permissões -----------------------------------------------------------------------------

  if has_function_privilege('authenticated', 'public.cancel_match(uuid, uuid, boolean)', 'execute')
    or has_function_privilege('anon', 'public.cancel_match(uuid, uuid, boolean)', 'execute') then
    raise exception 'só o service_role deveria executar cancel_match';
  end if;

  raise notice 'cancel_match: todos os testes passaram';
end;
$$;

rollback;
