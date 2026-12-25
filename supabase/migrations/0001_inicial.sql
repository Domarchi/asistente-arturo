-- Esquema inicial: Asistente de Administración de edificios (Chile)
-- Montos en pesos chilenos enteros (bigint). Alícuotas en porcentaje (numeric).

create extension if not exists pgcrypto;

-- ───────────── Edificios, unidades y personas ─────────────
create table public.edificios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  direccion text,
  comuna text,
  rut text,
  datos_transferencia text,            -- banco, cuenta, RUT, correo para comprobantes
  fondo_reserva_pct numeric(5,2) not null default 5 check (fondo_reserva_pct >= 0),
  interes_mora_pct numeric(5,2) not null default 0 check (interes_mora_pct >= 0), -- % mensual
  dia_vencimiento smallint not null default 10 check (dia_vencimiento between 1 and 28),
  recordar_morosos boolean not null default false,
  notas text,
  creado_en timestamptz not null default now()
);

create table public.unidades (
  id uuid primary key default gen_random_uuid(),
  edificio_id uuid not null references public.edificios(id) on delete cascade,
  numero text not null,
  tipo text not null default 'departamento'
    check (tipo in ('departamento','local','oficina','estacionamiento','bodega','otro')),
  alicuota numeric(8,4) not null default 0 check (alicuota >= 0),
  notas text,
  creado_en timestamptz not null default now(),
  unique (edificio_id, numero)
);
create index on public.unidades (edificio_id);

create table public.personas (
  id uuid primary key default gen_random_uuid(),
  unidad_id uuid not null references public.unidades(id) on delete cascade,
  nombre text not null,
  rol text not null default 'propietario' check (rol in ('propietario','arrendatario','otro')),
  email text,
  telefono text,
  rut text,
  recibe_cobro boolean not null default true,
  creado_en timestamptz not null default now()
);
create index on public.personas (unidad_id);

create table public.proveedores (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  rubro text,
  contacto text,
  email text,
  telefono text,
  notas text,
  creado_en timestamptz not null default now()
);

-- ───────────── Documentos (archivos en Storage) ─────────────
create table public.documentos (
  id uuid primary key default gen_random_uuid(),
  edificio_id uuid references public.edificios(id) on delete cascade,
  tipo text not null default 'otro'
    check (tipo in ('reglamento','acta','boleta','cotizacion','contrato','comprobante','certificado','foto','otro')),
  nombre text not null,
  storage_path text not null unique,
  mime_type text,
  fecha date not null default current_date,
  creado_en timestamptz not null default now()
);
create index on public.documentos (edificio_id);

-- ───────────── Gastos comunes ─────────────
create table public.periodos (
  id uuid primary key default gen_random_uuid(),
  edificio_id uuid not null references public.edificios(id) on delete cascade,
  mes date not null check (extract(day from mes) = 1),   -- siempre el día 1 del mes
  estado text not null default 'borrador' check (estado in ('borrador','emitido','cerrado')),
  vencimiento date,
  emitido_en timestamptz,
  creado_en timestamptz not null default now(),
  unique (edificio_id, mes)
);

create table public.gastos (
  id uuid primary key default gen_random_uuid(),
  periodo_id uuid not null references public.periodos(id) on delete cascade,
  categoria text not null default 'otros'
    check (categoria in ('remuneraciones','consumos','mantencion','reparaciones','aseo','seguros','administracion','otros')),
  descripcion text not null,
  monto bigint not null check (monto >= 0),
  proveedor_id uuid references public.proveedores(id) on delete set null,
  documento_id uuid references public.documentos(id) on delete set null,
  creado_en timestamptz not null default now()
);
create index on public.gastos (periodo_id);

create table public.cobros (
  id uuid primary key default gen_random_uuid(),
  periodo_id uuid not null references public.periodos(id) on delete cascade,
  unidad_id uuid not null references public.unidades(id) on delete cascade,
  gasto_comun bigint not null,
  fondo_reserva bigint not null default 0,
  saldo_anterior bigint not null default 0,   -- deuda arrastrada (informativo; el saldo real sale de la vista)
  interes bigint not null default 0,
  total_mes bigint not null,                  -- gasto_comun + fondo_reserva + interes (lo que se cobra este mes)
  vencimiento date not null,
  creado_en timestamptz not null default now(),
  unique (periodo_id, unidad_id)
);
create index on public.cobros (unidad_id);

create table public.pagos (
  id uuid primary key default gen_random_uuid(),
  unidad_id uuid not null references public.unidades(id) on delete cascade,
  fecha date not null default current_date,
  monto bigint not null check (monto > 0),
  medio text not null default 'transferencia' check (medio in ('transferencia','efectivo','cheque','deposito','otro')),
  comprobante_id uuid references public.documentos(id) on delete set null,
  nota text,
  creado_en timestamptz not null default now()
);
create index on public.pagos (unidad_id);

-- ───────────── Reclamos, mantenciones, asambleas ─────────────
create table public.reclamos (
  id uuid primary key default gen_random_uuid(),
  edificio_id uuid not null references public.edificios(id) on delete cascade,
  unidad_id uuid references public.unidades(id) on delete set null,
  titulo text not null,
  descripcion text,
  estado text not null default 'abierto' check (estado in ('abierto','en_curso','resuelto')),
  prioridad text not null default 'normal' check (prioridad in ('baja','normal','alta','urgente')),
  respuesta text,
  resuelto_en timestamptz,
  creado_en timestamptz not null default now()
);
create index on public.reclamos (edificio_id, estado);

create table public.reclamo_fotos (
  reclamo_id uuid not null references public.reclamos(id) on delete cascade,
  documento_id uuid not null references public.documentos(id) on delete cascade,
  primary key (reclamo_id, documento_id)
);

create table public.mantenciones (
  id uuid primary key default gen_random_uuid(),
  edificio_id uuid not null references public.edificios(id) on delete cascade,
  equipo text not null,
  proveedor_id uuid references public.proveedores(id) on delete set null,
  frecuencia_meses smallint not null default 12 check (frecuencia_meses between 1 and 120),
  ultima_fecha date,
  proxima_fecha date not null,
  obligatoria boolean not null default false,
  notas text,
  creado_en timestamptz not null default now()
);
create index on public.mantenciones (proxima_fecha);

create table public.asambleas (
  id uuid primary key default gen_random_uuid(),
  edificio_id uuid not null references public.edificios(id) on delete cascade,
  tipo text not null default 'ordinaria' check (tipo in ('ordinaria','extraordinaria')),
  fecha timestamptz not null,
  lugar text,
  tabla text,
  estado text not null default 'programada' check (estado in ('programada','realizada','cancelada')),
  asistencia_pct numeric(5,2),
  acta text,
  acuerdos text,
  creado_en timestamptz not null default now()
);
create index on public.asambleas (edificio_id, fecha);

-- ───────────── Historial de envíos ─────────────
create table public.envios (
  id uuid primary key default gen_random_uuid(),
  canal text not null check (canal in ('correo','whatsapp')),
  tipo text not null,                         -- cobro, cobranza, aviso, convocatoria, resumen…
  edificio_id uuid references public.edificios(id) on delete set null,
  unidad_id uuid references public.unidades(id) on delete set null,
  persona_id uuid references public.personas(id) on delete set null,
  destinatario text not null,
  asunto text,
  estado text not null default 'enviado' check (estado in ('enviado','error','abierto_whatsapp')),
  proveedor_id_mensaje text,                  -- id de Resend
  error text,
  referencia_id uuid,                         -- cobro, asamblea, etc.
  creado_en timestamptz not null default now()
);
create index on public.envios (unidad_id, tipo, creado_en desc);

-- ───────────── Ajustes (una sola fila) ─────────────
create table public.ajustes (
  id boolean primary key default true check (id),
  nombre_administrador text not null default 'Arturo',
  firma text not null default 'Arturo — Administración',
  email_administrador text,
  telefono_administrador text,
  correo_modo_prueba boolean not null default true  -- true: todos los correos van solo al administrador
);
insert into public.ajustes default values;

-- ───────────── Vista de saldos (base de morosidad) ─────────────
create view public.saldos_unidades with (security_invoker = true) as
select
  u.id as unidad_id,
  u.edificio_id,
  u.numero,
  u.alicuota,
  coalesce(c.total_cobrado, 0) as total_cobrado,
  coalesce(p.total_pagado, 0) as total_pagado,
  coalesce(c.total_cobrado, 0) - coalesce(p.total_pagado, 0) as saldo
from public.unidades u
left join lateral (
  select sum(total_mes) as total_cobrado
  from public.cobros where unidad_id = u.id
) c on true
left join lateral (
  select sum(monto) as total_pagado from public.pagos where unidad_id = u.id
) p on true;

-- ───────────── Seguridad: solo usuarios con sesión (Arturo) ─────────────
do $$
declare t text;
begin
  foreach t in array array['edificios','unidades','personas','proveedores','documentos','periodos','gastos',
                           'cobros','pagos','reclamos','reclamo_fotos','mantenciones','asambleas','envios','ajustes']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "solo_autenticados" on public.%I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- Permisos explícitos para la API (los proyectos nuevos de Supabase no los dan solos).
-- "anon" (visitante sin sesión) no recibe ninguno.
do $$
declare t text;
begin
  foreach t in array array['edificios','unidades','personas','proveedores','documentos','periodos','gastos',
                           'cobros','pagos','reclamos','reclamo_fotos','mantenciones','asambleas','envios','ajustes']
  loop
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
  end loop;
end $$;
revoke all on public.saldos_unidades from anon;
grant select on public.saldos_unidades to authenticated, service_role;

-- Bucket privado para archivos
insert into storage.buckets (id, name, public) values ('documentos', 'documentos', false)
on conflict (id) do nothing;

create policy "documentos_autenticados" on storage.objects for all to authenticated
  using (bucket_id = 'documentos') with check (bucket_id = 'documentos');
