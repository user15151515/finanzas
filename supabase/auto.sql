-- Conexión automática, en pruebas. Nada de esto toca "movimientos".
create table public.banco_estado (state uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, creado timestamptz not null default now());
create table public.banco_sesion (user_id uuid primary key references auth.users(id) on delete cascade, session_id text not null, cuentas jsonb not null, hasta timestamptz, creado timestamptz not null default now());
create table public.banco_prueba (id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade, visto timestamptz not null default now(), clave text not null, dato jsonb not null, unique (user_id, clave));
create table public.iphone_clave (user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade, clave text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), creado timestamptz not null default now());
create table public.iphone_prueba (id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade, llego timestamptz not null default now(), dato jsonb not null);
alter table public.banco_estado enable row level security;
alter table public.banco_sesion enable row level security;
alter table public.banco_prueba enable row level security;
alter table public.iphone_clave enable row level security;
alter table public.iphone_prueba enable row level security;
revoke all on public.banco_estado, public.banco_sesion, public.banco_prueba, public.iphone_clave, public.iphone_prueba from anon, authenticated;
grant select, insert on public.iphone_clave to authenticated;
create policy propia_ver on public.iphone_clave for select to authenticated using ((select auth.uid()) = user_id);
create policy propia_crear on public.iphone_clave for insert to authenticated with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.banco_estado, public.banco_sesion, public.banco_prueba, public.iphone_clave, public.iphone_prueba to service_role;
