-- Esquema aplicado en Supabase. Cada usuario solo puede ver y tocar sus filas.
create table public.movimientos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  importe numeric(12,2) not null,
  concepto text not null,
  tipo text not null check (tipo in ('tarjeta','transferencia','interes','inversion')),
  clase text not null check (clase in ('dia','fuera','paga','interes','regalo','prestamo','traspaso','inversion','duda')),
  categoria text,
  manual boolean not null default false,
  orden integer not null default 0,
  tx_id text,
  nota text check (char_length(nota) <= 80),
  creado timestamptz not null default now()
);
create index movimientos_user_fecha on public.movimientos (user_id, fecha desc);
create unique index movimientos_user_tx on public.movimientos (user_id, tx_id) where tx_id is not null;
-- "viajes" ya no se usa en la app.
create table public.viajes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null, desde date not null, hasta date not null, check (hasta >= desde)
);
create index viajes_user on public.viajes (user_id);
create table public.ajustes (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  datos jsonb not null default '{}'::jsonb
);
alter table public.movimientos enable row level security;
alter table public.viajes enable row level security;
alter table public.ajustes enable row level security;
create policy propios on public.movimientos for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy propios on public.viajes for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy propios on public.ajustes for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.movimientos, public.viajes, public.ajustes from anon;
grant select, insert, update, delete on public.movimientos, public.viajes, public.ajustes to authenticated;
create function public.ping() returns integer language sql stable security invoker set search_path = '' as 'select 1';
revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
-- App de una sola persona: con una cuenta creada, el registro queda cerrado.
create schema if not exists private;
create function private.una_sola_cuenta() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users) then raise exception 'Registro cerrado'; end if;
  return new;
end $$;
revoke all on function private.una_sola_cuenta() from public, anon, authenticated;
create trigger una_sola_cuenta before insert on auth.users for each row execute function private.una_sola_cuenta();
