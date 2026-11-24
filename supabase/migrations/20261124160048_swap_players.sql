-- O anfitrião troca dois jogadores de times diferentes de lugar na sala de espera.
--
-- As duas cadeiras trocam na mesma transação, com a mesa travada. O índice único
-- room_players_active_seat_key (room_id, seat) where left_at is null é verificado linha a
-- linha e não pode ser adiado, então um UPDATE que troca as duas cadeiras de uma vez
-- esbarraria nele. A troca tira o primeiro jogador do índice por um instante (left_at
-- preenchido), passa o segundo para a cadeira dele e devolve o primeiro na cadeira do
-- segundo. Quem lê a mesa de fora só vê o estado antes ou depois da transação.
--
-- Os jogadores são identificados pela mesma chave da tela (src/lib/room/player-key.ts):
-- o user_id das pessoas, ou 'bot:' mais o id da linha dos bots.
--
-- Só o service_role executa, a partir das Server Functions.

create function public.swap_players(
  p_room_id uuid,
  p_user_id uuid,
  p_first_key text,
  p_second_key text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
  v_first public.room_players%rowtype;
  v_second public.room_players%rowtype;
begin
  -- Trava a mesa: não disputa as cadeiras com join_room(), add_bot() nem start_match().
  select r.* into v_room
  from public.rooms r
  where r.id = p_room_id
  for update;

  if not found then
    return 'not_found';
  end if;

  if v_room.host_id <> p_user_id then
    return 'not_host';
  end if;

  if v_room.status <> 'waiting' then
    return 'not_waiting';
  end if;

  select rp.* into v_first
  from public.room_players rp
  where rp.room_id = p_room_id
    and rp.left_at is null
    and coalesce(rp.user_id::text, 'bot:' || rp.id::text) = p_first_key;

  select rp.* into v_second
  from public.room_players rp
  where rp.room_id = p_room_id
    and rp.left_at is null
    and coalesce(rp.user_id::text, 'bot:' || rp.id::text) = p_second_key;

  if v_first.id is null or v_second.id is null then
    return 'not_member';
  end if;

  if v_first.id = v_second.id or v_first.team = v_second.team then
    return 'same_team';
  end if;

  update public.room_players set left_at = now() where id = v_first.id;
  update public.room_players set seat = v_first.seat where id = v_second.id;
  update public.room_players set seat = v_second.seat, left_at = null where id = v_first.id;

  return 'ok';
end;
$$;

comment on function public.swap_players(uuid, uuid, text, text) is
  'O anfitrião troca dois jogadores de times diferentes de cadeira, numa transação, com a mesa travada.';

revoke execute on function public.swap_players(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.swap_players(uuid, uuid, text, text) to service_role;
