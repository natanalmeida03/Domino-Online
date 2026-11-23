-- Perfis dos jogadores. Cada usuário do Supabase Auth (inclusive anônimo) tem um perfil
-- com o nome escolhido na tela inicial.
--
-- Os clientes só leem o próprio perfil. A escrita é feita pelo servidor (Server Functions
-- com o cliente administrativo), depois de validar o nome com validatePlayerName().

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    constraint profiles_display_name_length check (char_length(display_name) between 2 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Perfil público de cada jogador (inclusive anônimo).';
comment on column public.profiles.display_name is 'Nome exibido na mesa, validado no servidor.';

-- Mantém updated_at em dia a cada alteração.
create function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

-- Row Level Security: sem policies de escrita, os clientes não alteram a tabela.
alter table public.profiles enable row level security;

create policy "Jogadores leem o próprio perfil"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

-- Acesso pela Data API: os clientes só leem; o service_role (cliente administrativo) escreve.
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant select, insert, update, delete on table public.profiles to service_role;
