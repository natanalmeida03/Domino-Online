-- O anfitrião cancela a partida em andamento.
--
-- - matches.status ganha 'cancelled': a partida termina sem vencedor e sem W.O.
-- - cancel_match() valida que quem pede é o anfitrião e, numa transação só, cancela a partida
--   e devolve a mesa para a espera (mesmos jogadores, duplas e regras, com o "Estou pronto"
--   das pessoas zerado) ou, com p_close_room, encerra a mesa para todos.
--
-- Só o service_role executa, a partir das Server Functions.

alter type public.match_status add value if not exists 'cancelled';

comment on column public.matches.status is
  'playing = em andamento; finished = terminou no placar ou por W.O.; cancelled = o anfitrião cancelou.';

create function public.cancel_match(
  p_room_id uuid,
  p_user_id uuid,
  p_close_room boolean default false
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
  v_match_id uuid;
begin
  select r.* into v_room
  from public.rooms r
  where r.id = p_room_id;

  if not found then
    return 'not_found';
  end if;

  if v_room.host_id <> p_user_id then
    return 'not_host';
  end if;

  -- Trava a rodada em andamento, depois a partida e por último a mesa: a mesma ordem de
  -- record_moves() e forfeit_match(), para nunca esperarem uma pela outra.
  perform 1
  from public.rounds r
  join public.matches m on m.id = r.match_id
  where m.room_id = p_room_id
    and m.status = 'playing'
    and r.status = 'playing'
  for update of r;

  select m.id into v_match_id
  from public.matches m
  where m.room_id = p_room_id
    and m.status = 'playing'
  for update;

  if not found then
    return 'no_match';
  end if;

  perform 1 from public.rooms r where r.id = p_room_id for update;

  -- Muda a versão da rodada: uma jogada que já estava a caminho recebe 'conflict' de
  -- record_moves() e, ao recarregar, encontra a partida cancelada.
  update public.rounds r
    set move_count = r.move_count + 1
    where r.match_id = v_match_id
      and r.status = 'playing';

  update public.matches
    set status = 'cancelled', finished_at = now()
    where id = v_match_id;

  if p_close_room then
    update public.rooms
      set status = 'finished', last_activity_at = now()
      where id = p_room_id;
    return 'closed';
  end if;

  -- De volta à sala de espera: as pessoas precisam dizer "Estou pronto" de novo (bots
  -- contam sempre como prontos).
  update public.room_players
    set is_ready = false
    where room_id = p_room_id
      and left_at is null
      and bot_level is null;

  update public.rooms
    set status = 'waiting', last_activity_at = now()
    where id = p_room_id;

  return 'waiting';
end;
$$;

comment on function public.cancel_match(uuid, uuid, boolean) is
  'O anfitrião cancela a partida em andamento (sem vencedor) e devolve a mesa para a espera '
  'ou, com p_close_room, encerra a mesa.';

revoke execute on function public.cancel_match(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.cancel_match(uuid, uuid, boolean) to service_role;
