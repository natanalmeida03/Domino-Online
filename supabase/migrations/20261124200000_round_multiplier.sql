-- Rodada fechada (jogo trancado) acumula: a próxima vale o dobro.
--
-- - O trancado não dá ponto para ninguém: a rodada termina sem dupla vencedora.
-- - A rodada seguinte a um trancado vale o dobro da trancada (2x, 4x, 8x...), até 1024x.
--   Na batida, os pontos já chegam multiplicados da Server Function (src/lib/game) e a
--   rodada seguinte volta a valer 1x.
-- - Sem vencedor, start_next_round() já exige que saia quem tem o 6|6, com ele.
--
-- O valor fica em rounds.multiplier, definido por start_next_round() a partir da rodada
-- anterior, e é lido pela Server Function para pontuar a batida.

alter table public.rounds
  add column multiplier smallint not null default 1
    constraint rounds_multiplier_range check (multiplier between 1 and 1024),
  drop constraint rounds_points_range,
  -- Até 4 pontos (batida de bucha nas duas pontas) vezes o maior multiplicador.
  add constraint rounds_points_range check (points between 0 and 4096),
  -- Rodadas antigas podiam ter um vencedor no trancado; a regra vale só daqui para a frente.
  add constraint rounds_blocked_without_winner
    check (end_reason is distinct from 'blocked' or (winner_team is null and winner_seat is null and points = 0))
    not valid;

comment on column public.rounds.multiplier is
  'Valor da rodada: 1x, ou 2x, 4x... depois de rodadas trancadas seguidas. Multiplica os pontos da batida.';

create or replace function public.start_next_round(
  p_match_id uuid,
  p_hands jsonb,
  p_starting_seat smallint
)
returns table (status text, round_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.matches%rowtype;
  v_previous public.rounds%rowtype;
  v_players integer;
  v_round_id uuid;
begin
  -- Trava a partida: duas chamadas para a mesma rodada nunca criam duas rodadas.
  select m.* into v_match
  from public.matches m
  where m.id = p_match_id
  for update;

  if not found then
    return query select 'not_found'::text, null::uuid;
    return;
  end if;

  if v_match.status <> 'playing' then
    return query select 'match_over'::text, null::uuid;
    return;
  end if;

  select r.* into v_previous
  from public.rounds r
  where r.match_id = p_match_id
  order by r.number desc
  limit 1;

  if not found then
    return query select 'not_found'::text, null::uuid;
    return;
  end if;

  if v_previous.status <> 'finished' then
    return query select 'round_in_progress'::text, v_previous.id;
    return;
  end if;

  select count(*) into v_players
  from public.room_players rp
  where rp.room_id = v_match.room_id
    and rp.left_at is null;

  if v_players <> 4 then
    return query select 'missing_players'::text, null::uuid;
    return;
  end if;

  -- Sai quem bateu a rodada anterior, com qualquer peça. Depois de um trancado não há
  -- vencedor: volta a sair quem tem o carroção de seis, com ele.
  if not private.is_valid_deal(p_hands)
    or p_starting_seat is null
    or p_starting_seat not between 0 and 3
    or (v_previous.winner_seat is not null and p_starting_seat <> v_previous.winner_seat)
    or (v_previous.winner_seat is null
        and not private.has_double_six(p_hands -> p_starting_seat::integer)) then
    return query select 'invalid_deal'::text, null::uuid;
    return;
  end if;

  insert into public.rounds as r (match_id, number, starting_seat, current_seat, board, multiplier)
  values (
    p_match_id, v_previous.number + 1, p_starting_seat, p_starting_seat,
    case
      when v_previous.winner_seat is null then '{"tiles": [], "openingTile": [6, 6]}'::jsonb
      else '{"tiles": [], "openingTile": null}'::jsonb
    end,
    -- Mesmo cálculo de nextRoundMultiplier() em src/lib/game/scoring.ts.
    case
      when v_previous.end_reason = 'blocked' then least(v_previous.multiplier * 2, 1024)
      else 1
    end
  )
  returning r.id into v_round_id;

  insert into public.hands (round_id, seat, user_id, tiles)
  select v_round_id, rp.seat, rp.user_id, p_hands -> rp.seat::integer
  from public.room_players rp
  where rp.room_id = v_match.room_id
    and rp.left_at is null;

  update public.rooms
    set last_activity_at = now()
    where id = v_match.room_id;

  return query select 'started'::text, v_round_id;
end;
$$;

comment on function public.start_next_round(uuid, jsonb, smallint) is
  'Cria a próxima rodada da partida (com o valor acumulado dos trancados) e grava as mãos, com a partida travada.';

revoke execute on function public.start_next_round(uuid, jsonb, smallint) from public, anon, authenticated;
grant execute on function public.start_next_round(uuid, jsonb, smallint) to service_role;
