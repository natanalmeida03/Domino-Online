-- Índice da chave estrangeira rooms.host_id (apontado pelo advisor de performance).
create index rooms_host_id_idx on public.rooms (host_id);
