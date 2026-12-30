grant select on public.movimientos to service_role;
-- Afinar: va_con enlaza un bizum con su compra, partes separa importes a otra categoría, afinar lo marca ella.
alter table public.movimientos add column va_con uuid references public.movimientos(id) on delete set null, add column partes jsonb, add column afinar boolean not null default false, add column revisado text[] not null default '{}';
alter table public.movimientos add column momento timestamptz, add column mensaje text, add column mcc text;
-- Avisos del iPhone: el tramo más bajo ya avisado cada mes. Solo lo usa la función "pago".
create table public.iphone_avisos (user_id uuid not null references auth.users(id) on delete cascade, mes text not null, tramo integer not null, primary key (user_id, mes));
alter table public.iphone_avisos enable row level security;
revoke all on public.iphone_avisos from anon, authenticated;
grant select, insert, update on public.iphone_avisos to service_role;
grant select on public.ajustes to service_role;
