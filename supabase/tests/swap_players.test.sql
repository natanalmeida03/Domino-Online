-- Teste de swap_players(): o anfitrião troca dois jogadores de times diferentes de cadeira
-- na mesma transação. Roda dentro de uma transação e desfaz no fim:
--
--   psql "$DATABASE_URL" -f supabase/tests/swap_players.test.sql
--
-- (ou cole no SQL Editor do Supabase). Qualquer falha interrompe com uma exceção.

begin;

-- Mesa completa: A (anfitrião, cadeira 0), B (cadeira 1), C (cadeira 2) e um bot (cadeira 3).
insert into auth.users (id, aud, role, is_anonymous)
values
  ('00000000-0000-4000-a000-0000000000a1', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-a000-0000000000b1', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-a000-0000000000c1', 'authenticated', 'authenticated', true);

insert into public.rooms (id, code, host_id, visibility)
values ('00000000-0000-4000-b000-0000000000c0', 'SWAP01',
        '00000000-0000-4000-a000-0000000000a1', 'private');

insert into public.room_players (room_id, user_id, seat, is_ready)
values
  ('00000000-0000-4000-b000-0000000000c0', '00000000-0000-4000-a000-0000000000a1', 0, false),
  ('00000000-0000-4000-b000-0000000000c0', '00000000-0000-4000-a000-0000000000b1', 1, true),
  ('00000000-0000-4000-b000-0000000000c0', '00000000-0000-4000-a000-0000000000c1', 2, false);

insert into public.room_players (id, room_id, seat, is_ready, bot_level, bot_name)
values ('00000000-0000-4000-c000-0000000000d1', '00000000-0000-4000-b000-0000000000c0',
        3, true, 'easy', 'Bot Zé');

do $$
declare
  v_room uuid := '00000000-0000-4000-b000-0000000000c0';
  v_host text := '00000000-0000-4000-a000-0000000000a1';
  v_b text := '00000000-0000-4000-a000-0000000000b1';
  v_c text := '00000000-0000-4000-a000-0000000000c1';
  v_bot text := 'bot:00000000-0000-4000-c000-0000000000d1';
begin
  -- Só o anfitrião troca, e só jogadores presentes de times diferentes.
  if public.swap_players(v_room, v_b::uuid, v_c, v_b) <> 'not_host' then
    raise exception 'quem não é anfitrião deveria receber not_host';
  end if;
  if public.swap_players(v_room, v_host::uuid, v_host, v_c) <> 'same_team' then
    raise exception 'jogadores do mesmo time deveriam dar same_team';
  end if;
  if public.swap_players(v_room, v_host::uuid, v_c, v_c) <> 'same_team' then
    raise exception 'o mesmo jogador deveria dar same_team';
  end if;
  if public.swap_players(v_room, v_host::uuid, v_c, 'bot:00000000-0000-4000-c000-000000000000')
    <> 'not_member' then
    raise exception 'jogador fora da mesa deveria dar not_member';
  end if;

  -- Mesa cheia: C (cadeira 2) troca com o bot (cadeira 3) sem esbarrar no índice único.
  if public.swap_players(v_room, v_host::uuid, v_c, v_bot) <> 'ok' then
    raise exception 'deveria trocar C com o bot';
  end if;
  if (select seat from public.room_players where user_id = v_c::uuid) <> 3
    or (select seat from public.room_players where id = '00000000-0000-4000-c000-0000000000d1') <> 2
  then
    raise exception 'C deveria ir para a cadeira 3 e o bot para a 2';
  end if;
  if exists (select 1 from public.room_players where room_id = v_room and left_at is not null) then
    raise exception 'ninguém deveria ficar marcado como fora da mesa';
  end if;

  -- O pronto de cada um vai junto.
  if public.swap_players(v_room, v_host::uuid, v_host, v_b) <> 'ok' then
    raise exception 'o anfitrião deveria trocar de lugar com B';
  end if;
  if (select seat from public.room_players where user_id = v_host::uuid) <> 1
    or (select seat from public.room_players where user_id = v_b::uuid) <> 0
    or not (select is_ready from public.room_players where user_id = v_b::uuid) then
    raise exception 'A e B deveriam trocar de cadeira, com B ainda pronto';
  end if;

  -- Mesa em jogo: não troca.
  update public.rooms set status = 'playing' where id = v_room;
  if public.swap_players(v_room, v_host::uuid, v_host, v_b) <> 'not_waiting' then
    raise exception 'mesa em jogo deveria dar not_waiting';
  end if;
end;
$$;

select 'ok: swap_players' as result;

rollback;
