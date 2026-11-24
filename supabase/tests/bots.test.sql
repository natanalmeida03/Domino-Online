-- Teste dos bots: add_bot(), remove_bot(), start_match() com bots, leave_room() e RLS das
-- mãos dos bots. Roda dentro de uma transação e desfaz no fim:
--
--   psql "$DATABASE_URL" -f supabase/tests/bots.test.sql
--
-- (ou cole no SQL Editor do Supabase). Qualquer falha interrompe com uma exceção.

begin;

-- A é o anfitrião, sozinho na mesa; B é uma pessoa de fora.
insert into auth.users (id, aud, role, is_anonymous)
values
  ('00000000-0000-4000-a000-0000000000a1', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-a000-0000000000b1', 'authenticated', 'authenticated', true);

insert into public.rooms (id, code, host_id, visibility)
values ('00000000-0000-4000-b000-0000000000b0', 'BOTS01',
        '00000000-0000-4000-a000-0000000000a1', 'private');

insert into public.room_players (room_id, user_id, seat, is_ready)
values ('00000000-0000-4000-b000-0000000000b0', '00000000-0000-4000-a000-0000000000a1', 0, true);

create temporary table deal on commit drop as
select '[
  [[0,0],[0,1],[0,2],[0,3],[0,4],[0,5],[0,6]],
  [[1,1],[1,2],[1,3],[1,4],[1,5],[1,6],[2,2]],
  [[2,3],[2,4],[2,5],[2,6],[3,3],[3,4],[3,5]],
  [[3,6],[4,4],[4,5],[4,6],[5,5],[5,6],[6,6]]
]'::jsonb as hands;

do $$
declare
  v_room uuid := '00000000-0000-4000-b000-0000000000b0';
  v_host uuid := '00000000-0000-4000-a000-0000000000a1';
  v_other uuid := '00000000-0000-4000-a000-0000000000b1';
  v_status text;
  v_bot uuid;
begin
  -- Só o anfitrião coloca bots, e só em cadeira livre e válida.
  if public.add_bot(v_room, v_other, 1::smallint, 'easy', 'Bot Zé') <> 'not_host' then
    raise exception 'quem não é anfitrião deveria receber not_host';
  end if;
  if public.add_bot(v_room, v_host, 0::smallint, 'easy', 'Bot Zé') <> 'seat_taken' then
    raise exception 'cadeira ocupada deveria dar seat_taken';
  end if;
  if public.add_bot(v_room, v_host, 4::smallint, 'easy', 'Bot Zé') <> 'invalid_seat' then
    raise exception 'cadeira fora da mesa deveria dar invalid_seat';
  end if;

  -- 1 pessoa + 3 bots.
  if public.add_bot(v_room, v_host, 1::smallint, 'easy', 'Bot Zé') <> 'ok'
    or public.add_bot(v_room, v_host, 2::smallint, 'medium', 'Bot Lia') <> 'ok'
    or public.add_bot(v_room, v_host, 3::smallint, 'hard', 'Bot Tião') <> 'ok' then
    raise exception 'deveria colocar os três bots';
  end if;

  -- Bot sem usuário e com nome é obrigatório.
  begin
    insert into public.room_players (room_id, seat, bot_level) values (v_room, 1, 'easy');
    raise exception 'bot sem nome deveria ser recusado';
  exception when check_violation then
    null;
  end;

  -- Ninguém entra pelo código com a mesa cheia de bots.
  select j.status into v_status from public.join_room('BOTS01', v_other) j;
  if v_status <> 'full' then
    raise exception 'mesa com bots nas cadeiras deveria estar cheia, deu %', v_status;
  end if;

  -- Tira um bot e a pessoa entra no lugar.
  select rp.id into v_bot from public.room_players rp where rp.room_id = v_room and rp.seat = 3;
  if public.remove_bot(v_room, v_other, v_bot) <> 'not_host' then
    raise exception 'quem não é anfitrião não deveria tirar bot';
  end if;
  if public.remove_bot(v_room, v_host, v_bot) <> 'ok' then
    raise exception 'o anfitrião deveria tirar o bot';
  end if;
  select j.status into v_status from public.join_room('BOTS01', v_other) j;
  if v_status <> 'joined' then
    raise exception 'a pessoa deveria entrar no lugar do bot, deu %', v_status;
  end if;
  update public.room_players set is_ready = true where room_id = v_room and user_id = v_other;

  -- Bot conta como pronto mesmo com is_ready falso (como depois do fim de uma partida).
  update public.room_players set is_ready = false where room_id = v_room and bot_level is not null;
  select s.status into v_status
  from public.start_match(v_room, v_host, (select hands from deal), 3::smallint) s;
  if v_status <> 'started' then
    raise exception 'a partida com bots deveria começar, deu %', v_status;
  end if;

  if (select count(*) from public.hands h
      join public.rounds r on r.id = h.round_id
      join public.matches m on m.id = r.match_id
      where m.room_id = v_room and h.user_id is null) <> 2 then
    raise exception 'as mãos dos dois bots deveriam ficar sem usuário';
  end if;
end;
$$;

-- RLS: o anfitrião lê só a própria mão, nunca a dos bots.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-a000-0000000000a1"}', true);

do $$
begin
  if (select count(*) from public.hands) <> 1 then
    raise exception 'o jogador deveria ler só a própria mão';
  end if;
  if (select count(*) from public.room_players where bot_level is not null) <> 2 then
    raise exception 'o jogador deveria ver os bots sentados na mesa';
  end if;
end;
$$;

reset role;

-- Mesa em espera com só bots depois que as pessoas saem: fecha.
insert into public.rooms (id, code, host_id, visibility)
values ('00000000-0000-4000-b000-0000000000b9', 'BOTS02',
        '00000000-0000-4000-a000-0000000000a1', 'private');
insert into public.room_players (room_id, user_id, seat)
values ('00000000-0000-4000-b000-0000000000b9', '00000000-0000-4000-a000-0000000000a1', 0);

do $$
declare
  v_room uuid := '00000000-0000-4000-b000-0000000000b9';
  v_host uuid := '00000000-0000-4000-a000-0000000000a1';
begin
  perform public.add_bot(v_room, v_host, 1::smallint, 'medium', 'Bot Bia');
  if public.leave_room(v_room, v_host) <> 'closed' then
    raise exception 'a mesa só com bots deveria fechar';
  end if;
  if (select status from public.rooms where id = v_room) <> 'finished' then
    raise exception 'a mesa deveria estar encerrada';
  end if;
end;
$$;

select 'ok: bots' as result;

rollback;
