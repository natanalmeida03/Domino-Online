-- Schema do jogo: mesas, jogadores da mesa, partidas, rodadas, mãos e jogadas.
--
-- Leitura: cada jogador só vê as mesas em que está (e as mesas públicas em espera, para o
-- matchmaking) e só vê as próprias peças. A quantidade de peças dos adversários fica em
-- rounds.tile_counts, mantida por trigger, sem expor as peças.
--
-- Escrita: nenhuma policy de insert/update/delete para clientes. Quem escreve são as Server
-- Functions com o cliente administrativo (service_role), depois de validar a jogada com a
-- lógica pura de src/lib/game.

-- Tipos ------------------------------------------------------------------------------------

create type public.room_visibility as enum ('public', 'private');
create type public.room_status as enum ('waiting', 'playing', 'finished');
create type public.match_status as enum ('playing', 'finished');
create type public.round_status as enum ('playing', 'finished');
create type public.round_end_reason as enum ('domino', 'blocked');
create type public.move_type as enum ('play', 'pass');
create type public.board_side as enum ('left', 'right');

-- Tabelas ----------------------------------------------------------------------------------

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique
    constraint rooms_code_format check (code ~ '^[A-Z0-9]{6}$'),
  host_id uuid not null references auth.users (id) on delete cascade,
  visibility public.room_visibility not null default 'public',
  status public.room_status not null default 'waiting',
  max_players smallint not null default 4
    constraint rooms_max_players_range check (max_players between 2 and 4),
  target_score smallint not null default 4
    constraint rooms_target_score_positive check (target_score > 0),
  created_at timestamptz not null default now()
);

comment on table public.rooms is 'Mesa de jogo. O código de 6 caracteres serve para convidar.';
comment on column public.rooms.target_score is 'Pontos que uma dupla precisa fazer para vencer a partida.';

create table public.room_players (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  seat smallint not null
    constraint room_players_seat_range check (seat between 0 and 3),
  -- Parceiros sentam frente a frente: lugares 0 e 2 são a dupla 0; 1 e 3, a dupla 1.
  team smallint not null generated always as (seat % 2) stored,
  is_ready boolean not null default false,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (room_id, user_id)
);

comment on table public.room_players is 'Jogadores sentados em cada mesa. left_at preenchido = saiu da mesa.';

-- Um lugar só pode ser ocupado por um jogador presente.
create unique index room_players_active_seat_key
  on public.room_players (room_id, seat)
  where left_at is null;
create index room_players_user_id_idx on public.room_players (user_id);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  team0_score smallint not null default 0 constraint matches_team0_score_positive check (team0_score >= 0),
  team1_score smallint not null default 0 constraint matches_team1_score_positive check (team1_score >= 0),
  status public.match_status not null default 'playing',
  winner_team smallint constraint matches_winner_team_range check (winner_team in (0, 1)),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint matches_winner_when_finished check ((status = 'finished') = (winner_team is not null))
);

comment on table public.matches is 'Partida dentro de uma mesa, até uma dupla chegar ao target_score.';

create index matches_room_id_idx on public.matches (room_id);
create unique index matches_one_playing_per_room
  on public.matches (room_id)
  where status = 'playing';

create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  number smallint not null constraint rounds_number_positive check (number > 0),
  starting_seat smallint not null constraint rounds_starting_seat_range check (starting_seat between 0 and 3),
  current_seat smallint not null constraint rounds_current_seat_range check (current_seat between 0 and 3),
  -- Mesa no formato de Board (src/lib/game): { "tiles": [[a, b], ...], "openingTile": [6, 6] | null }.
  board jsonb not null default '{"tiles": [], "openingTile": null}'::jsonb,
  -- Quantidade de peças na mão de cada lugar (índice 1 = lugar 0). Mantida pelo trigger de hands.
  tile_counts smallint[] not null default '{0,0,0,0}',
  status public.round_status not null default 'playing',
  end_reason public.round_end_reason,
  winner_team smallint constraint rounds_winner_team_range check (winner_team in (0, 1)),
  points smallint not null default 0 constraint rounds_points_range check (points between 0 and 4),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (match_id, number),
  constraint rounds_end_reason_when_finished check ((status = 'finished') = (end_reason is not null))
);

comment on table public.rounds is 'Rodada de uma partida. As mãos ficam em hands, visíveis só para o dono.';
comment on column public.rounds.tile_counts is 'Peças na mão de cada lugar (posição 1 = lugar 0), sem expor quais são.';

create unique index rounds_one_playing_per_match
  on public.rounds (match_id)
  where status = 'playing';

create table public.hands (
  round_id uuid not null references public.rounds (id) on delete cascade,
  seat smallint not null constraint hands_seat_range check (seat between 0 and 3),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Peças no formato de Tile (src/lib/game): [[a, b], ...].
  tiles jsonb not null
    constraint hands_tiles_is_array check (jsonb_typeof(tiles) = 'array'),
  primary key (round_id, seat),
  unique (round_id, user_id)
);

comment on table public.hands is 'Peças de cada jogador na rodada. Só o dono lê.';

create index hands_user_id_idx on public.hands (user_id);

create table public.moves (
  id bigint generated always as identity primary key,
  round_id uuid not null references public.rounds (id) on delete cascade,
  seat smallint not null constraint moves_seat_range check (seat between 0 and 3),
  type public.move_type not null,
  tile jsonb,
  side public.board_side,
  created_at timestamptz not null default now(),
  constraint moves_play_has_tile check (
    (type = 'play' and tile is not null and side is not null)
    or (type = 'pass' and tile is null and side is null)
  )
);

comment on table public.moves is 'Histórico de jogadas e passes de cada rodada.';

create index moves_round_id_idx on public.moves (round_id, id);

-- Mantém rounds.tile_counts em dia ---------------------------------------------------------

create function public.sync_round_tile_counts()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.rounds
      set tile_counts[old.seat + 1] = 0
      where id = old.round_id;
    return old;
  end if;

  update public.rounds
    set tile_counts[new.seat + 1] = jsonb_array_length(new.tiles)
    where id = new.round_id;
  return new;
end;
$$;

create trigger hands_sync_round_tile_counts
  after insert or update of tiles or delete on public.hands
  for each row
  execute function public.sync_round_tile_counts();

revoke execute on function public.sync_round_tile_counts() from public, anon, authenticated;

-- Funções auxiliares das policies ----------------------------------------------------------
-- Ficam em um schema fora da Data API. São security definer para consultar room_players sem
-- cair de novo no RLS (o que geraria recursão nas policies de room_players).

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function private.is_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.room_players rp
    where rp.room_id = p_room_id
      and rp.user_id = (select auth.uid())
      and rp.left_at is null
  );
$$;

create function private.is_match_member(p_match_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.matches m
    join public.room_players rp on rp.room_id = m.room_id
    where m.id = p_match_id
      and rp.user_id = (select auth.uid())
      and rp.left_at is null
  );
$$;

create function private.is_round_member(p_round_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.rounds r
    join public.matches m on m.id = r.match_id
    join public.room_players rp on rp.room_id = m.room_id
    where r.id = p_round_id
      and rp.user_id = (select auth.uid())
      and rp.left_at is null
  );
$$;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- Row Level Security -----------------------------------------------------------------------

alter table public.rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.matches enable row level security;
alter table public.rounds enable row level security;
alter table public.hands enable row level security;
alter table public.moves enable row level security;

create policy "Jogadores leem suas mesas e as mesas públicas em espera"
  on public.rooms
  for select
  to authenticated
  using (
    (visibility = 'public' and status = 'waiting')
    or private.is_room_member(id)
  );

create policy "Jogadores veem quem está nas suas mesas e nas mesas públicas em espera"
  on public.room_players
  for select
  to authenticated
  using (
    private.is_room_member(room_id)
    or exists (
      select 1
      from public.rooms r
      where r.id = room_id
        and r.visibility = 'public'
        and r.status = 'waiting'
    )
  );

create policy "Jogadores leem as partidas das suas mesas"
  on public.matches
  for select
  to authenticated
  using (private.is_room_member(room_id));

create policy "Jogadores leem as rodadas das suas mesas"
  on public.rounds
  for select
  to authenticated
  using (private.is_match_member(match_id));

create policy "Jogadores leem só a própria mão"
  on public.hands
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Jogadores leem as jogadas das suas mesas"
  on public.moves
  for select
  to authenticated
  using (private.is_round_member(round_id));

-- Acesso pela Data API: os clientes só leem; o service_role (cliente administrativo) escreve.

revoke all on table
  public.rooms, public.room_players, public.matches, public.rounds, public.hands, public.moves
  from anon, authenticated;
grant select on table
  public.rooms, public.room_players, public.matches, public.rounds, public.hands, public.moves
  to authenticated;
grant select, insert, update, delete on table
  public.rooms, public.room_players, public.matches, public.rounds, public.hands, public.moves
  to service_role;
grant usage, select on sequence public.moves_id_seq to service_role;

-- Realtime ---------------------------------------------------------------------------------
-- O Realtime respeita o RLS. hands fica fora: cada jogador busca a própria mão.

alter publication supabase_realtime
  add table public.rooms, public.room_players, public.matches, public.rounds, public.moves;
