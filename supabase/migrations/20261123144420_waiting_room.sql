-- Sala de espera em tempo real.
--
-- - rooms.turn_time guarda o tempo por jogada escolhido nas "Regras da casa" (null = livre).
-- - rooms.last_activity_at marca a última mudança na mesa; mesas em espera paradas por mais
--   de 30 minutos são encerradas por close_stale_waiting_rooms().
-- - leave_room() tira um jogador da mesa (saída ou remoção pelo anfitrião), passa o posto de
--   anfitrião para o próximo jogador e fecha a mesa quando ela esvazia.
--
-- As funções são executadas só pelo service_role, a partir das Server Functions.

alter table public.rooms
  add column turn_time smallint default 30
    constraint rooms_turn_time_values check (turn_time in (30, 60)),
  add column last_activity_at timestamptz not null default now();

comment on column public.rooms.turn_time is 'Segundos por jogada (30 ou 60); null = tempo livre.';
comment on column public.rooms.last_activity_at is 'Última mudança na mesa ou nos jogadores dela.';

create index rooms_waiting_last_activity_idx
  on public.rooms (last_activity_at)
  where status = 'waiting';

-- Qualquer mudança nos jogadores conta como atividade da mesa -----------------------------

create function private.touch_room_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.rooms
    set last_activity_at = now()
    where id = coalesce(new.room_id, old.room_id);
  return null;
end;
$$;

revoke execute on function private.touch_room_activity() from public, anon, authenticated;

create trigger room_players_touch_room_activity
  after insert or update or delete on public.room_players
  for each row
  execute function private.touch_room_activity();

-- Saída da mesa -----------------------------------------------------------------------------

create function public.leave_room(p_room_id uuid, p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
  v_next_host uuid;
begin
  -- Trava a mesa para não disputar com join_room() nem com outra saída.
  select r.* into v_room
  from public.rooms r
  where r.id = p_room_id
  for update;

  if not found then
    return 'not_found';
  end if;

  update public.room_players rp
    set left_at = now(), is_ready = false
    where rp.room_id = p_room_id
      and rp.user_id = p_user_id
      and rp.left_at is null;

  if not found then
    return 'not_member';
  end if;

  -- Quem ficou há mais tempo na mesa vira o novo anfitrião.
  select rp.user_id into v_next_host
  from public.room_players rp
  where rp.room_id = p_room_id
    and rp.left_at is null
  order by rp.joined_at, rp.seat
  limit 1;

  if v_next_host is null then
    update public.rooms set status = 'finished' where id = p_room_id;
    return 'closed';
  end if;

  if v_room.host_id = p_user_id then
    update public.rooms set host_id = v_next_host where id = p_room_id;
    return 'host_transferred';
  end if;

  return 'left';
end;
$$;

comment on function public.leave_room(uuid, uuid) is
  'Tira o jogador da mesa, passa o posto de anfitrião adiante e fecha a mesa vazia.';

revoke execute on function public.leave_room(uuid, uuid) from public, anon, authenticated;
grant execute on function public.leave_room(uuid, uuid) to service_role;

-- Mesas em espera abandonadas ---------------------------------------------------------------

create function public.close_stale_waiting_rooms()
returns integer
language sql
security definer
set search_path = ''
as $$
  with closed as (
    update public.rooms
      set status = 'finished'
      where status = 'waiting'
        and last_activity_at < now() - interval '30 minutes'
      returning 1
  )
  select count(*)::integer from closed;
$$;

comment on function public.close_stale_waiting_rooms() is
  'Encerra as mesas em espera sem atividade há mais de 30 minutos.';

revoke execute on function public.close_stale_waiting_rooms() from public, anon, authenticated;
grant execute on function public.close_stale_waiting_rooms() to service_role;
