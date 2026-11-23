-- Entrada em uma mesa pelo código, com checagem atômica de vagas.
--
-- A função trava a linha da mesa (select ... for update), então duas entradas simultâneas
-- na mesma mesa são feitas uma depois da outra e nunca passam do limite de jogadores. O
-- índice room_players_active_seat_key continua garantindo um jogador por lugar.
--
-- Só o service_role executa: quem chama é a Server Function joinRoom(), depois de
-- identificar o jogador pela sessão.

create function public.join_room(p_code text, p_user_id uuid)
returns table (status text, room_id uuid, seat smallint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
  v_current_seat smallint;
  v_free_seat smallint;
begin
  select r.* into v_room
  from public.rooms r
  where r.code = p_code
  for update;

  if not found then
    return query select 'not_found'::text, null::uuid, null::smallint;
    return;
  end if;

  -- Já está na mesa (recarregou a página ou abriu o link de novo): nada a fazer.
  select rp.seat into v_current_seat
  from public.room_players rp
  where rp.room_id = v_room.id
    and rp.user_id = p_user_id
    and rp.left_at is null;

  if found then
    return query select 'already_member'::text, v_room.id, v_current_seat;
    return;
  end if;

  if v_room.status = 'playing' then
    return query select 'started'::text, v_room.id, null::smallint;
    return;
  end if;

  if v_room.status = 'finished' then
    return query select 'closed'::text, v_room.id, null::smallint;
    return;
  end if;

  -- Primeiro lugar livre. Em duplas (4 lugares) os lugares alternam entre as duplas
  -- (0 e 2 = dupla 0; 1 e 3 = dupla 1), então a mesa vai sendo preenchida equilibrada.
  select s.seat::smallint into v_free_seat
  from generate_series(0, v_room.max_players - 1) as s (seat)
  where not exists (
    select 1
    from public.room_players rp
    where rp.room_id = v_room.id
      and rp.seat = s.seat
      and rp.left_at is null
  )
  order by s.seat
  limit 1;

  if v_free_seat is null then
    return query select 'full'::text, v_room.id, null::smallint;
    return;
  end if;

  -- Quem já saiu da mesa antes volta com a mesma linha, em um lugar novo. (A constraint vai
  -- pelo nome porque room_id e seat também são nomes das colunas de saída da função.)
  insert into public.room_players as rp (room_id, user_id, seat)
  values (v_room.id, p_user_id, v_free_seat)
  on conflict on constraint room_players_pkey do update
    set seat = excluded.seat,
        left_at = null,
        is_ready = false,
        joined_at = now();

  return query select 'joined'::text, v_room.id, v_free_seat;
end;
$$;

comment on function public.join_room(text, uuid) is
  'Coloca o jogador no primeiro lugar livre da mesa em espera, travando a mesa contra entradas simultâneas.';

revoke execute on function public.join_room(text, uuid) from public, anon, authenticated;
grant execute on function public.join_room(text, uuid) to service_role;
