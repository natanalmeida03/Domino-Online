-- Reconexão, abandono (W.O.) e limpeza de mesas.
--
-- - room_players.last_seen_at é o "sinal de vida" do jogador: a tela da partida chama
--   touch_player() a cada poucos segundos. É o relógio em que o servidor confia para dizer
--   que alguém sumiu (a Presence do Realtime só serve para o ícone na tela).
-- - forfeit_match() encerra a partida por W.O.: a dupla de quem abandonou (ou sumiu por
--   tempo demais) perde, e a mesa é encerrada.
-- - cleanup_abandoned_rooms() roda pelo pg_cron: apaga as mesas abandonadas e os usuários
--   anônimos antigos que não estão em nenhuma mesa.
--
-- As funções são executadas só pelo service_role (Server Functions) e pelo pg_cron.

alter table public.room_players
  add column last_seen_at timestamptz not null default now();

comment on column public.room_players.last_seen_at is
  'Último sinal de vida do jogador com a partida aberta (touch_player).';

alter table public.matches
  add column forfeit_seat smallint
    constraint matches_forfeit_seat_range check (forfeit_seat between 0 and 3),
  add constraint matches_forfeit_only_when_finished
    check (forfeit_seat is null or status = 'finished');

comment on column public.matches.forfeit_seat is
  'Lugar de quem abandonou a partida. Preenchido = partida encerrada por W.O.';

-- Sinal de vida -----------------------------------------------------------------------------

create function public.touch_player(p_room_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with touched as (
    update public.room_players rp
      set last_seen_at = now()
      where rp.room_id = p_room_id
        and rp.user_id = p_user_id
        and rp.left_at is null
      returning 1
  )
  select exists (select 1 from touched);
$$;

comment on function public.touch_player(uuid, uuid) is
  'Marca o sinal de vida do jogador na mesa. Devolve false se ele não está sentado nela.';

revoke execute on function public.touch_player(uuid, uuid) from public, anon, authenticated;
grant execute on function public.touch_player(uuid, uuid) to service_role;

-- W.O. --------------------------------------------------------------------------------------

create function public.forfeit_match(
  p_room_id uuid,
  p_user_id uuid,
  p_absent_seconds integer default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.matches%rowtype;
  v_player public.room_players%rowtype;
begin
  -- Trava a rodada em andamento antes da partida, na mesma ordem de record_moves(), para
  -- as duas nunca esperarem uma pela outra.
  perform 1
  from public.rounds r
  join public.matches m on m.id = r.match_id
  where m.room_id = p_room_id
    and m.status = 'playing'
    and r.status = 'playing'
  for update of r;

  select m.* into v_match
  from public.matches m
  where m.room_id = p_room_id
    and m.status = 'playing'
  for update;

  if not found then
    return 'no_match';
  end if;

  select rp.* into v_player
  from public.room_players rp
  where rp.room_id = p_room_id
    and rp.user_id = p_user_id
    and rp.left_at is null;

  if not found then
    return 'not_member';
  end if;

  -- W.O. pedido por outro jogador: só vale se o sinal de vida parou há tempo suficiente.
  -- Conta a partir do começo da partida, para quem ficou parado na sala de espera.
  if p_absent_seconds is not null
    and greatest(v_player.last_seen_at, v_match.created_at)
      > now() - make_interval(secs => p_absent_seconds) then
    return 'not_absent';
  end if;

  -- Muda a versão da rodada: uma jogada que já estava a caminho recebe 'conflict' de
  -- record_moves() e, ao recarregar, encontra a partida encerrada.
  update public.rounds r
    set move_count = r.move_count + 1
    where r.match_id = v_match.id
      and r.status = 'playing';

  update public.matches
    set status = 'finished',
        winner_team = 1 - (v_player.seat % 2),
        forfeit_seat = v_player.seat,
        finished_at = now()
    where id = v_match.id;

  update public.rooms
    set status = 'finished', last_activity_at = now()
    where id = p_room_id;

  return 'ok';
end;
$$;

comment on function public.forfeit_match(uuid, uuid, integer) is
  'Encerra a partida por W.O. contra a dupla do jogador e fecha a mesa. Com p_absent_seconds, '
  'só se o jogador está sem sinal de vida há esse tempo.';

revoke execute on function public.forfeit_match(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.forfeit_match(uuid, uuid, integer) to service_role;

-- Limpeza periódica -------------------------------------------------------------------------

create index rooms_last_activity_idx on public.rooms (last_activity_at);

create function public.cleanup_abandoned_rooms()
returns table (rooms_deleted integer, users_deleted integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rooms integer;
  v_users integer;
begin
  perform public.close_stale_waiting_rooms();

  -- Mesas em espera ou em jogo sem nenhum sinal de vida há 2 horas (todos fecharam a aba) e
  -- mesas encerradas há mais de 1 dia. O resto (partidas, rodadas, mãos) vai em cascata.
  with deleted as (
    delete from public.rooms r
      where (r.status in ('waiting', 'playing') and r.last_activity_at < now() - interval '2 hours')
         or (r.status = 'finished' and r.last_activity_at < now() - interval '1 day')
      returning 1
  )
  select count(*)::integer into v_rooms from deleted;

  -- Usuários anônimos sem uso há 30 dias e que não estão em nenhuma mesa.
  with deleted as (
    delete from auth.users u
      where u.is_anonymous
        and greatest(u.created_at, u.last_sign_in_at) < now() - interval '30 days'
        and not exists (select 1 from public.room_players rp where rp.user_id = u.id)
        and not exists (select 1 from public.rooms r where r.host_id = u.id)
      returning 1
  )
  select count(*)::integer into v_users from deleted;

  return query select v_rooms, v_users;
end;
$$;

comment on function public.cleanup_abandoned_rooms() is
  'Apaga mesas abandonadas (2 h sem atividade) ou encerradas há 1 dia e usuários anônimos '
  'sem mesa e sem uso há 30 dias. Roda pelo pg_cron.';

revoke execute on function public.cleanup_abandoned_rooms() from public, anon, authenticated;
grant execute on function public.cleanup_abandoned_rooms() to service_role;

create extension if not exists pg_cron with schema pg_catalog;

-- A cada 15 minutos. cron.schedule() com o mesmo nome substitui o agendamento anterior.
select cron.schedule(
  'limpeza-de-mesas',
  '*/15 * * * *',
  'select public.cleanup_abandoned_rooms()'
);
