-- Teste do RLS do schema do jogo. Roda tudo dentro de uma transação e desfaz no fim,
-- então pode ser executado no projeto da nuvem sem deixar dados:
--
--   psql "$DATABASE_URL" -f supabase/tests/game_rls.test.sql
--
-- (ou cole no SQL Editor do Supabase). Qualquer falha interrompe com uma exceção.

begin;

-- Dados de teste (como postgres, que ignora o RLS) -----------------------------------------
-- A e B estão na mesa privada; C é um jogador de fora.

insert into auth.users (id, aud, role, is_anonymous)
values
  ('00000000-0000-4000-a000-00000000000a', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-a000-00000000000b', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-a000-00000000000c', 'authenticated', 'authenticated', true);

insert into public.rooms (id, code, host_id, visibility, status)
values ('00000000-0000-4000-b000-000000000001', 'TESTE1',
        '00000000-0000-4000-a000-00000000000a', 'private', 'playing');

insert into public.room_players (room_id, user_id, seat)
values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000a', 0),
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000b', 1);

insert into public.matches (id, room_id)
values ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000001');

insert into public.rounds (id, match_id, number, starting_seat, current_seat)
values ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-c000-000000000001', 1, 0, 0);

insert into public.hands (round_id, seat, user_id, tiles)
values
  ('00000000-0000-4000-d000-000000000001', 0, '00000000-0000-4000-a000-00000000000a',
   '[[6,6],[0,1],[2,3]]'),
  ('00000000-0000-4000-d000-000000000001', 1, '00000000-0000-4000-a000-00000000000b',
   '[[4,5],[1,1]]');

insert into public.moves (round_id, seat, type)
values ('00000000-0000-4000-d000-000000000001', 1, 'pass');

-- Jogador A --------------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "00000000-0000-4000-a000-00000000000a", "role": "authenticated"}', true);

do $$
begin
  if (select count(*) from public.hands where round_id = '00000000-0000-4000-d000-000000000001') <> 1 then
    raise exception 'A deveria ler só a própria mão';
  end if;
  if exists (select 1 from public.hands where user_id <> '00000000-0000-4000-a000-00000000000a') then
    raise exception 'A leu a mão de outro jogador';
  end if;
  if (select tile_counts from public.rounds where id = '00000000-0000-4000-d000-000000000001') <> '{3,2,0,0}'::smallint[] then
    raise exception 'tile_counts deveria mostrar quantas peças cada um tem';
  end if;
  if (select count(*) from public.room_players where room_id = '00000000-0000-4000-b000-000000000001') <> 2 or (select count(*) from public.moves where round_id = '00000000-0000-4000-d000-000000000001') <> 1 then
    raise exception 'A deveria ver os jogadores e as jogadas da própria mesa';
  end if;

  begin
    update public.hands set tiles = '[]' where seat = 0;
    raise exception 'A conseguiu alterar a própria mão';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.moves (round_id, seat, type)
    values ('00000000-0000-4000-d000-000000000001', 0, 'pass');
    raise exception 'A conseguiu registrar uma jogada direto pela API';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Jogador C (fora da mesa) -----------------------------------------------------------------

select set_config('request.jwt.claims',
  '{"sub": "00000000-0000-4000-a000-00000000000c", "role": "authenticated"}', true);

do $$
begin
  if exists (select 1 from public.hands where round_id = '00000000-0000-4000-d000-000000000001')
    or exists (select 1 from public.rooms where id = '00000000-0000-4000-b000-000000000001')
    or exists (select 1 from public.room_players where room_id = '00000000-0000-4000-b000-000000000001')
    or exists (select 1 from public.matches where id = '00000000-0000-4000-c000-000000000001')
    or exists (select 1 from public.rounds where id = '00000000-0000-4000-d000-000000000001')
    or exists (select 1 from public.moves where round_id = '00000000-0000-4000-d000-000000000001') then
    raise exception 'C leu dados de uma mesa privada da qual não participa';
  end if;
end;
$$;

-- Visitante sem login (anon) ---------------------------------------------------------------

reset role;
set local role anon;

do $$
begin
  perform 1 from public.hands;
  raise exception 'anon conseguiu consultar hands';
exception when insufficient_privilege then null;
end;
$$;

reset role;
select 'ok: RLS do jogo' as result;

rollback;
