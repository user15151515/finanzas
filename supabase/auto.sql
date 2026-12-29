grant select on public.movimientos to service_role;
-- Afinar: va_con enlaza un bizum con su compra, partes separa importes a otra categoría, afinar lo marca ella.
alter table public.movimientos add column va_con uuid references public.movimientos(id) on delete set null, add column partes jsonb, add column afinar boolean not null default false, add column revisado text[] not null default '{}';
alter table public.movimientos add column momento timestamptz, add column mensaje text, add column mcc text;
