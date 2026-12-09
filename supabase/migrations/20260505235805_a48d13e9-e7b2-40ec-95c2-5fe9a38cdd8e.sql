
-- Catálogo de productos del menú
create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  categoria text not null,
  subcategoria text,
  precio numeric(10,2) not null,
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_menu_items_activo on public.menu_items(activo);
create index if not exists idx_menu_items_categoria on public.menu_items(categoria);

-- Clientes corporativos
create table if not exists public.cotizacion_clientes (
  id uuid primary key default gen_random_uuid(),
  empresa text not null,
  contacto_nombre text not null,
  contacto_email text not null,
  contacto_telefono text,
  rfc text,
  notas text,
  created_at timestamptz not null default now()
);

-- Cotizaciones
create table if not exists public.cotizaciones (
  id uuid primary key default gen_random_uuid(),
  folio text not null unique,
  cliente_id uuid references public.cotizacion_clientes(id) on delete set null,
  fecha_emision date not null default current_date,
  fecha_evento date,
  num_pax integer not null default 1,
  sucursal text not null,
  tipo_evento text,
  descuento_porcentaje numeric(5,2) not null default 0,
  cargo_servicio numeric(10,2) not null default 0,
  iva_porcentaje numeric(5,2) not null default 16,
  subtotal numeric(10,2) not null default 0,
  monto_descuento numeric(10,2) not null default 0,
  monto_iva numeric(10,2) not null default 0,
  total numeric(10,2) not null default 0,
  estado text not null default 'borrador'
    check (estado in ('borrador','enviada','aceptada','rechazada')),
  notas_internas text,
  notas_cliente text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cotizaciones_estado on public.cotizaciones(estado);
create index if not exists idx_cotizaciones_cliente on public.cotizaciones(cliente_id);

-- Líneas
create table if not exists public.cotizacion_items (
  id uuid primary key default gen_random_uuid(),
  cotizacion_id uuid not null references public.cotizaciones(id) on delete cascade,
  nombre_producto text not null,
  precio_unitario numeric(10,2) not null,
  cantidad integer not null default 1,
  subtotal numeric(10,2) generated always as (precio_unitario * cantidad) stored,
  orden integer not null default 0
);

create index if not exists idx_cotizacion_items_cotizacion on public.cotizacion_items(cotizacion_id);

-- RLS
alter table public.menu_items enable row level security;
alter table public.cotizacion_clientes enable row level security;
alter table public.cotizaciones enable row level security;
alter table public.cotizacion_items enable row level security;

-- menu_items policies
drop policy if exists "Admin HR view menu" on public.menu_items;
create policy "Admin HR view menu" on public.menu_items for select to authenticated using (is_admin_or_hr(auth.uid()));
drop policy if exists "Admin HR insert menu" on public.menu_items;
create policy "Admin HR insert menu" on public.menu_items for insert to authenticated with check (is_admin_or_hr(auth.uid()));
drop policy if exists "Admin HR update menu" on public.menu_items;
create policy "Admin HR update menu" on public.menu_items for update to authenticated using (is_admin_or_hr(auth.uid())) with check (is_admin_or_hr(auth.uid()));
drop policy if exists "Admin delete menu" on public.menu_items;
create policy "Admin delete menu" on public.menu_items for delete to authenticated using (has_role(auth.uid(),'admin'::app_role));

-- cotizacion_clientes policies
drop policy if exists "Admin HR view clientes" on public.cotizacion_clientes;
create policy "Admin HR view clientes" on public.cotizacion_clientes for select to authenticated using (is_admin_or_hr(auth.uid()));
drop policy if exists "Admin HR insert clientes" on public.cotizacion_clientes;
create policy "Admin HR insert clientes" on public.cotizacion_clientes for insert to authenticated with check (is_admin_or_hr(auth.uid()));
drop policy if exists "Admin HR update clientes" on public.cotizacion_clientes;
create policy "Admin HR update clientes" on public.cotizacion_clientes for update to authenticated using (is_admin_or_hr(auth.uid())) with check (is_admin_or_hr(auth.uid()));
drop policy if exists "Admin delete clientes" on public.cotizacion_clientes;
create policy "Admin delete clientes" on public.cotizacion_clientes for delete to authenticated using (has_role(auth.uid(),'admin'::app_role));

-- cotizaciones policies
drop policy if exists "Admin HR view cotizaciones" on public.cotizaciones;
create policy "Admin HR view cotizaciones" on public.cotizaciones for select to authenticated using (is_admin_or_hr(auth.uid()));
drop policy if exists "Admin HR insert cotizaciones" on public.cotizaciones;
create policy "Admin HR insert cotizaciones" on public.cotizaciones for insert to authenticated with check (is_admin_or_hr(auth.uid()));
drop policy if exists "Admin HR update cotizaciones" on public.cotizaciones;
create policy "Admin HR update cotizaciones" on public.cotizaciones for update to authenticated using (is_admin_or_hr(auth.uid())) with check (is_admin_or_hr(auth.uid()));
drop policy if exists "Admin delete cotizaciones" on public.cotizaciones;
create policy "Admin delete cotizaciones" on public.cotizaciones for delete to authenticated using (has_role(auth.uid(),'admin'::app_role));

-- cotizacion_items policies
drop policy if exists "Admin HR view cot items" on public.cotizacion_items;
create policy "Admin HR view cot items" on public.cotizacion_items for select to authenticated using (is_admin_or_hr(auth.uid()));
drop policy if exists "Admin HR insert cot items" on public.cotizacion_items;
create policy "Admin HR insert cot items" on public.cotizacion_items for insert to authenticated with check (is_admin_or_hr(auth.uid()));
drop policy if exists "Admin HR update cot items" on public.cotizacion_items;
create policy "Admin HR update cot items" on public.cotizacion_items for update to authenticated using (is_admin_or_hr(auth.uid())) with check (is_admin_or_hr(auth.uid()));
drop policy if exists "Admin HR delete cot items" on public.cotizacion_items;
create policy "Admin HR delete cot items" on public.cotizacion_items for delete to authenticated using (is_admin_or_hr(auth.uid()));

-- Folio auto-generado
create or replace function public.generar_folio_cotizacion()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  anio text := to_char(now(),'YYYY');
  ultimo integer;
begin
  if new.folio is null or new.folio = '' then
    select coalesce(max(cast(split_part(folio,'-',3) as integer)),0) into ultimo
    from public.cotizaciones
    where folio like 'COT-' || anio || '-%';
    new.folio := 'COT-' || anio || '-' || lpad((ultimo+1)::text,3,'0');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_folio on public.cotizaciones;
create trigger trg_folio before insert on public.cotizaciones
  for each row execute function public.generar_folio_cotizacion();

drop trigger if exists trg_cotizaciones_updated_at on public.cotizaciones;
create trigger trg_cotizaciones_updated_at before update on public.cotizaciones
  for each row execute function public.update_updated_at_column();
