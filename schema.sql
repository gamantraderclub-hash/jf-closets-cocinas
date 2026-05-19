-- =============================================================================
-- JF Clósets y Cocinas — Esquema Supabase v1.0
-- =============================================================================
-- Sistema interno para José Ferney + 5 empleados.
-- Roles: owner (José) · admin · empleado · lectura
-- =============================================================================
-- INSTRUCCIONES:
-- 1. Crear proyecto en https://supabase.com
-- 2. Ir a SQL Editor → New Query
-- 3. Pegar este archivo completo y ejecutar (Run)
-- 4. Verificar en Table Editor que todas las tablas estén creadas
-- 5. Activar Auth: Authentication → Providers → habilitar Email y Google
-- =============================================================================

-- -----------------------------------------------------------------------------
-- EXTENSIONES Y UTILIDADES
-- -----------------------------------------------------------------------------

create extension if not exists "pgcrypto";

-- Función helper: trigger para mantener updated_at
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- TABLA 1: PROFILES (extiende auth.users con datos del negocio)
-- -----------------------------------------------------------------------------

create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  nombre      text not null,
  telefono    text,
  cargo       text,            -- Ej: "Carpintero", "Instalador"
  foto_url    text,
  role        text not null default 'empleado'
              check (role in ('owner','admin','empleado','lectura')),
  activo      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger profiles_updated_at
  before update on profiles
  for each row execute function set_updated_at();

-- Helpers de rol — usadas en todas las políticas RLS de abajo
create or replace function is_admin()
returns boolean language sql security definer stable as $$
  select exists(
    select 1 from profiles
    where id = auth.uid() and role in ('owner','admin') and activo
  );
$$;

create or replace function can_write()
returns boolean language sql security definer stable as $$
  select exists(
    select 1 from profiles
    where id = auth.uid() and role in ('owner','admin','empleado') and activo
  );
$$;

create or replace function current_role_name()
returns text language sql security definer stable as $$
  select role from profiles where id = auth.uid();
$$;

-- -----------------------------------------------------------------------------
-- TABLA 2: INVITATIONS (códigos de invitación)
-- -----------------------------------------------------------------------------

create table invitations (
  id          uuid primary key default gen_random_uuid(),
  code        text unique not null,
  role        text not null check (role in ('admin','empleado','lectura')),
  nombre_invitado text,        -- Para que José sepa quién es el código antes de usarse
  invited_by  uuid references auth.users(id),
  used_by     uuid references auth.users(id),
  used_at     timestamptz,
  expires_at  timestamptz not null default (now() + interval '7 days'),
  created_at  timestamptz not null default now()
);

create index invitations_code_idx on invitations(code) where used_at is null;

-- -----------------------------------------------------------------------------
-- TABLA 3: CLIENTES
-- -----------------------------------------------------------------------------

create table clientes (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  telefono    text,
  email       text,
  direccion   text,
  ciudad      text default 'Pereira',
  notas       text,
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger clientes_updated_at before update on clientes
  for each row execute function set_updated_at();

create index clientes_nombre_idx on clientes(nombre);

-- -----------------------------------------------------------------------------
-- TABLA 4: PROYECTOS
-- -----------------------------------------------------------------------------

create table proyectos (
  id            uuid primary key default gen_random_uuid(),
  cliente_id    uuid references clientes(id) on delete set null,
  nombre        text not null,
  descripcion   text,
  tipo          text,             -- closet, cocina, biblioteca, etc.
  valor_total   numeric(14,2) not null default 0,
  estado        text not null default 'cotizacion'
                check (estado in ('cotizacion','aprobado','en_proceso','completado','cancelado')),
  fecha_inicio          date,
  fecha_entrega_estimada date,
  fecha_entrega_real    date,
  notas         text,
  created_by    uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create trigger proyectos_updated_at before update on proyectos
  for each row execute function set_updated_at();

create index proyectos_estado_idx on proyectos(estado);
create index proyectos_cliente_idx on proyectos(cliente_id);

-- -----------------------------------------------------------------------------
-- TABLA 5: ABONOS (pagos parciales de proyectos)
-- -----------------------------------------------------------------------------

create table abonos (
  id          uuid primary key default gen_random_uuid(),
  proyecto_id uuid not null references proyectos(id) on delete cascade,
  monto       numeric(14,2) not null check (monto > 0),
  fecha       date not null default current_date,
  metodo      text default 'efectivo',  -- efectivo, transferencia, nequi, daviplata
  referencia  text,                      -- # de transacción si aplica
  notas       text,
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now()
);

create index abonos_proyecto_idx on abonos(proyecto_id);

-- Vista útil: saldo por proyecto
create or replace view proyectos_con_saldo as
select
  p.*,
  coalesce(sum(a.monto), 0) as total_abonado,
  p.valor_total - coalesce(sum(a.monto), 0) as saldo_pendiente
from proyectos p
left join abonos a on a.proyecto_id = p.id
group by p.id;

-- -----------------------------------------------------------------------------
-- TABLA 6: PRESUPUESTOS
-- -----------------------------------------------------------------------------

create table presupuestos (
  id              uuid primary key default gen_random_uuid(),
  proyecto_id     uuid references proyectos(id) on delete cascade,
  nombre          text not null,
  subtotal        numeric(14,2) not null default 0,
  margen_porcentaje numeric(5,2) not null default 30,
  total           numeric(14,2) not null default 0,
  utilidad        numeric(14,2) not null default 0,    -- SENSIBLE: oculto a empleados
  notas           text,
  created_by      uuid references auth.users(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger presupuestos_updated_at before update on presupuestos
  for each row execute function set_updated_at();

create table presupuesto_items (
  id              uuid primary key default gen_random_uuid(),
  presupuesto_id  uuid not null references presupuestos(id) on delete cascade,
  descripcion     text not null,
  cantidad        numeric(10,3) not null default 1,
  unidad          text default 'und',
  precio_unitario numeric(14,2) not null default 0,
  costo_unitario  numeric(14,2) not null default 0,    -- SENSIBLE
  total           numeric(14,2) not null default 0,
  orden           int not null default 0
);

create index presupuesto_items_pres_idx on presupuesto_items(presupuesto_id);

-- -----------------------------------------------------------------------------
-- TABLA 7: CONTRATOS
-- -----------------------------------------------------------------------------

create table contratos (
  id              uuid primary key default gen_random_uuid(),
  proyecto_id     uuid references proyectos(id) on delete set null,
  numero          text unique,                  -- Ej: "CON-2026-0042"
  valor           numeric(14,2) not null,
  valor_en_letras text,
  cuota_inicial   numeric(14,2),
  cuota_final     numeric(14,2),
  fecha_firma     date,
  fecha_entrega   date,
  pdf_path        text,                          -- ruta en Supabase Storage
  estado          text not null default 'borrador'
                  check (estado in ('borrador','firmado','anulado')),
  cliente_nombre  text,                          -- snapshot por si cambia el cliente
  cliente_cedula  text,
  cliente_direccion text,
  contenido_html  text,                          -- HTML completo para regenerar PDF
  created_by      uuid references auth.users(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger contratos_updated_at before update on contratos
  for each row execute function set_updated_at();

-- -----------------------------------------------------------------------------
-- TABLA 8: COTIZACIONES RÁPIDAS
-- -----------------------------------------------------------------------------

create table cotizaciones (
  id              uuid primary key default gen_random_uuid(),
  tipo            text not null,                 -- closet, cocina, biblioteca
  medidas         jsonb,                          -- {alto, ancho, fondo}
  material        text,
  extras          jsonb,                          -- [{nombre, precio}]
  precio_total    numeric(14,2) not null,
  utilidad        numeric(14,2),                  -- SENSIBLE
  cliente_nombre  text,
  cliente_telefono text,
  enviada_whatsapp boolean default false,
  created_by      uuid references auth.users(id),
  created_at      timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- TABLA 9: AGENDA (eventos del calendario)
-- -----------------------------------------------------------------------------

create table eventos_agenda (
  id            uuid primary key default gen_random_uuid(),
  titulo        text not null,
  descripcion   text,
  tipo          text default 'visita',     -- visita, instalacion, entrega, otra
  fecha_inicio  timestamptz not null,
  fecha_fin     timestamptz,
  cliente_id    uuid references clientes(id) on delete set null,
  proyecto_id   uuid references proyectos(id) on delete set null,
  ubicacion     text,
  recordatorio_enviado boolean default false,
  completado    boolean default false,
  created_by    uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create trigger eventos_agenda_updated_at before update on eventos_agenda
  for each row execute function set_updated_at();

create index eventos_fecha_idx on eventos_agenda(fecha_inicio);

-- -----------------------------------------------------------------------------
-- TABLA 10: TAREAS (Kanban)
-- -----------------------------------------------------------------------------

create table tareas (
  id            uuid primary key default gen_random_uuid(),
  titulo        text not null,
  descripcion   text,
  estado        text not null default 'pendiente'
                check (estado in ('pendiente','en_progreso','completada','cancelada')),
  prioridad     text not null default 'media'
                check (prioridad in ('baja','media','alta','urgente')),
  asignado_a    uuid references profiles(id) on delete set null,
  proyecto_id   uuid references proyectos(id) on delete set null,
  fecha_limite  date,
  completed_at  timestamptz,
  orden         int default 0,
  created_by    uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create trigger tareas_updated_at before update on tareas
  for each row execute function set_updated_at();

create index tareas_asignado_idx on tareas(asignado_a);
create index tareas_estado_idx on tareas(estado);

-- -----------------------------------------------------------------------------
-- TABLA 11: INVENTARIO
-- -----------------------------------------------------------------------------

create table inventario (
  id              uuid primary key default gen_random_uuid(),
  codigo          text unique,
  nombre          text not null,
  categoria       text,                         -- tableros, herrajes, pintura, etc.
  unidad          text default 'und',
  stock_actual    numeric(12,3) not null default 0,
  stock_minimo    numeric(12,3) not null default 0,
  precio_unitario numeric(14,2) not null default 0,
  proveedor       text,
  ubicacion       text,                          -- bodega, estante, etc.
  notas           text,
  activo          boolean default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger inventario_updated_at before update on inventario
  for each row execute function set_updated_at();

create index inventario_stock_critico_idx on inventario(stock_actual)
  where stock_actual <= stock_minimo;

create table inventario_movimientos (
  id              uuid primary key default gen_random_uuid(),
  inventario_id   uuid not null references inventario(id) on delete cascade,
  tipo            text not null check (tipo in ('entrada','salida','ajuste')),
  cantidad        numeric(12,3) not null,
  stock_resultante numeric(12,3) not null,
  motivo          text,
  proyecto_id     uuid references proyectos(id) on delete set null,
  created_by      uuid references auth.users(id),
  created_at      timestamptz not null default now()
);

create index inv_mov_item_idx on inventario_movimientos(inventario_id);

-- -----------------------------------------------------------------------------
-- TABLA 12: EMPLEADOS Y NÓMINA (sensible — solo admin)
-- -----------------------------------------------------------------------------

create table empleados (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid references auth.users(id) on delete set null,  -- si también tiene login
  nombre          text not null,
  cedula          text,
  cargo           text,
  salario_base    numeric(14,2) not null default 0,
  tipo_contrato   text default 'prestacion',     -- prestacion, fijo, indefinido
  fecha_ingreso   date,
  telefono        text,
  activo          boolean default true,
  notas           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger empleados_updated_at before update on empleados
  for each row execute function set_updated_at();

create table nomina (
  id              uuid primary key default gen_random_uuid(),
  empleado_id     uuid not null references empleados(id) on delete cascade,
  periodo_inicio  date not null,
  periodo_fin     date not null,
  dias_trabajados int not null default 0,
  horas_extra     numeric(6,2) default 0,
  salario_base    numeric(14,2) not null default 0,
  bonificaciones  numeric(14,2) default 0,
  deducciones     numeric(14,2) default 0,
  total_pagar     numeric(14,2) not null default 0,
  estado          text not null default 'borrador'
                  check (estado in ('borrador','aprobado','pagado')),
  fecha_pago      date,
  notas           text,
  created_by      uuid references auth.users(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger nomina_updated_at before update on nomina
  for each row execute function set_updated_at();

create index nomina_empleado_idx on nomina(empleado_id);
create index nomina_periodo_idx on nomina(periodo_inicio);

-- -----------------------------------------------------------------------------
-- TABLA 13: DESPIECE (optimización de cortes)
-- -----------------------------------------------------------------------------

create table despiece (
  id              uuid primary key default gen_random_uuid(),
  proyecto_id     uuid references proyectos(id) on delete cascade,
  nombre          text not null,
  piezas          jsonb not null,                -- [{nombre, ancho, alto, cantidad, material}]
  optimizacion    jsonb,                          -- resultado del algoritmo
  total_tableros  numeric(8,2),
  desperdicio_pct numeric(5,2),
  created_by      uuid references auth.users(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger despiece_updated_at before update on despiece
  for each row execute function set_updated_at();

-- -----------------------------------------------------------------------------
-- TABLA 14: DISEÑOS 3D (renders desde foto)
-- -----------------------------------------------------------------------------

create table disenos_3d (
  id              uuid primary key default gen_random_uuid(),
  proyecto_id     uuid references proyectos(id) on delete set null,
  nombre          text not null,
  foto_original_path text,                       -- Supabase Storage
  render_path     text,
  prompt          text,                          -- el prompt al modelo de imagen
  notas           text,
  created_by      uuid references auth.users(id),
  created_at      timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- TABLA 15: CHAT IA (historial del asistente)
-- -----------------------------------------------------------------------------

create table chats_ia (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  titulo      text default 'Nueva conversación',
  mensajes    jsonb not null default '[]'::jsonb,  -- [{role, content, ts}]
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger chats_ia_updated_at before update on chats_ia
  for each row execute function set_updated_at();

create index chats_ia_user_idx on chats_ia(user_id);

-- Tabla de uso para tracking de costos
create table ia_uso (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid references auth.users(id) on delete set null,
  modelo          text,
  tokens_input    int,
  tokens_output   int,
  costo_estimado_usd numeric(10,6),
  created_at      timestamptz not null default now()
);

create index ia_uso_user_fecha_idx on ia_uso(user_id, created_at);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) — Políticas por rol
-- =============================================================================

-- Activar RLS en todas las tablas
alter table profiles                enable row level security;
alter table invitations             enable row level security;
alter table clientes                enable row level security;
alter table proyectos               enable row level security;
alter table abonos                  enable row level security;
alter table presupuestos            enable row level security;
alter table presupuesto_items       enable row level security;
alter table contratos               enable row level security;
alter table cotizaciones            enable row level security;
alter table eventos_agenda          enable row level security;
alter table tareas                  enable row level security;
alter table inventario              enable row level security;
alter table inventario_movimientos  enable row level security;
alter table empleados               enable row level security;
alter table nomina                  enable row level security;
alter table despiece                enable row level security;
alter table disenos_3d              enable row level security;
alter table chats_ia                enable row level security;
alter table ia_uso                  enable row level security;

-- -----------------------------------------------------------------------------
-- PROFILES: todos ven todos los perfiles (para mostrar nombres en tareas etc.)
--          cada uno edita el suyo; admin puede cambiar roles
-- -----------------------------------------------------------------------------
create policy profiles_select on profiles for select
  using (auth.uid() is not null);

create policy profiles_update_self on profiles for update
  using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from profiles where id = auth.uid()));

create policy profiles_admin_all on profiles for all
  using (is_admin())
  with check (is_admin());

-- -----------------------------------------------------------------------------
-- INVITATIONS: admin crea/lee; cualquier autenticado puede canjear (vía RPC)
-- -----------------------------------------------------------------------------
create policy invitations_admin on invitations for all
  using (is_admin())
  with check (is_admin());

-- -----------------------------------------------------------------------------
-- DATOS COMPARTIDOS (lectura todos, escritura empleados+)
-- clientes, proyectos, abonos, eventos, tareas, inventario, despiece, 3d
-- -----------------------------------------------------------------------------

-- CLIENTES
create policy clientes_select on clientes for select using (auth.uid() is not null);
create policy clientes_write  on clientes for insert with check (can_write());
create policy clientes_update on clientes for update using (can_write());
create policy clientes_delete on clientes for delete using (is_admin());

-- PROYECTOS
create policy proyectos_select on proyectos for select using (auth.uid() is not null);
create policy proyectos_write  on proyectos for insert with check (can_write());
create policy proyectos_update on proyectos for update using (can_write());
create policy proyectos_delete on proyectos for delete using (is_admin());

-- ABONOS
create policy abonos_select on abonos for select using (auth.uid() is not null);
create policy abonos_write  on abonos for insert with check (can_write());
create policy abonos_update on abonos for update using (is_admin());
create policy abonos_delete on abonos for delete using (is_admin());

-- EVENTOS AGENDA
create policy eventos_select on eventos_agenda for select using (auth.uid() is not null);
create policy eventos_write  on eventos_agenda for insert with check (can_write());
create policy eventos_update on eventos_agenda for update using (can_write());
create policy eventos_delete on eventos_agenda for delete using (can_write());

-- TAREAS
create policy tareas_select on tareas for select using (auth.uid() is not null);
create policy tareas_write  on tareas for insert with check (can_write());
create policy tareas_update on tareas for update using (
  can_write() and (asignado_a = auth.uid() or is_admin() or created_by = auth.uid())
);
create policy tareas_delete on tareas for delete using (is_admin());

-- INVENTARIO
create policy inventario_select on inventario for select using (auth.uid() is not null);
create policy inventario_write  on inventario for all using (can_write()) with check (can_write());
create policy inv_mov_select on inventario_movimientos for select using (auth.uid() is not null);
create policy inv_mov_write  on inventario_movimientos for insert with check (can_write());

-- DESPIECE
create policy despiece_all on despiece for all using (can_write()) with check (can_write());
create policy despiece_select on despiece for select using (auth.uid() is not null);

-- DISEÑOS 3D
create policy disenos_all on disenos_3d for all using (can_write()) with check (can_write());
create policy disenos_select on disenos_3d for select using (auth.uid() is not null);

-- -----------------------------------------------------------------------------
-- DATOS SENSIBLES (solo admin/owner)
-- presupuestos, contratos, cotizaciones, empleados, nomina
-- -----------------------------------------------------------------------------

-- PRESUPUESTOS: empleados ven pero NO la utilidad ni costo_unitario
-- (esto se controla en el frontend ocultando esas columnas según rol)
create policy presupuestos_select on presupuestos for select using (auth.uid() is not null);
create policy presupuestos_admin  on presupuestos for all using (is_admin()) with check (is_admin());

create policy presupuesto_items_select on presupuesto_items for select using (auth.uid() is not null);
create policy presupuesto_items_admin  on presupuesto_items for all using (is_admin()) with check (is_admin());

-- CONTRATOS: solo admin
create policy contratos_admin on contratos for all using (is_admin()) with check (is_admin());

-- COTIZACIONES: solo admin (porque tienen utilidad)
create policy cotizaciones_admin on cotizaciones for all using (is_admin()) with check (is_admin());

-- EMPLEADOS y NÓMINA: SOLO ADMIN
create policy empleados_admin on empleados for all using (is_admin()) with check (is_admin());
create policy nomina_admin    on nomina    for all using (is_admin()) with check (is_admin());

-- -----------------------------------------------------------------------------
-- CHAT IA: cada usuario ve solo sus propias conversaciones
-- -----------------------------------------------------------------------------
create policy chats_ia_own on chats_ia for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy ia_uso_own on ia_uso for select using (user_id = auth.uid() or is_admin());
create policy ia_uso_insert on ia_uso for insert with check (user_id = auth.uid());

-- =============================================================================
-- RPC: Canjear código de invitación
-- =============================================================================
-- Función security-definer que cualquier usuario autenticado puede llamar.
-- Valida el código, crea/actualiza su profile con el rol indicado.

create or replace function redeem_invitation(invite_code text, user_nombre text)
returns jsonb language plpgsql security definer as $$
declare
  inv record;
  result_role text;
begin
  -- Buscar invitación válida
  select * into inv from invitations
  where code = invite_code
    and used_at is null
    and expires_at > now()
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Código inválido o expirado');
  end if;

  -- Marcar como usada
  update invitations
    set used_by = auth.uid(), used_at = now()
    where id = inv.id;

  -- Crear o actualizar perfil
  insert into profiles (id, nombre, role)
    values (auth.uid(), user_nombre, inv.role)
    on conflict (id) do update
      set role = excluded.role, nombre = excluded.nombre;

  return jsonb_build_object('ok', true, 'role', inv.role);
end;
$$;

grant execute on function redeem_invitation(text, text) to authenticated;

-- =============================================================================
-- RPC: Auto-crear profile en signup (para que José sea owner la primera vez)
-- =============================================================================
-- IMPORTANTE: Después de correr este SQL, ejecutá lo siguiente DESPUÉS de que
-- José se registre por primera vez con email/password:
--
--   update profiles set role = 'owner' where id = '<id-de-jose>';
--
-- Y para sembrar la primera invitación (si querés probar):
--
--   insert into invitations (code, role, nombre_invitado, invited_by)
--   values ('TEST-1234', 'empleado', 'Empleado de prueba', '<id-de-jose>');

-- Trigger para auto-crear profile cuando alguien se registra
create or replace function handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  -- Solo crear si no existe ya (puede haberlo creado redeem_invitation)
  insert into profiles (id, nombre, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nombre', new.email),
    'lectura'  -- por defecto sin permisos; admin debe promover o usar código
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- =============================================================================
-- STORAGE: Buckets para PDFs de contratos y fotos de diseños 3D
-- =============================================================================
-- IMPORTANTE: ejecutar estos comandos en SQL Editor DESPUÉS de crear los
-- buckets manualmente en Storage → Create bucket:
--   - "contratos" (privado)
--   - "disenos" (privado)
--   - "logos" (público, para el logo de JF)

-- Políticas de storage (descomentar y ejecutar después de crear los buckets):

-- create policy "contratos_admin_read" on storage.objects for select
--   using (bucket_id = 'contratos' and is_admin());
-- create policy "contratos_admin_write" on storage.objects for insert
--   with check (bucket_id = 'contratos' and is_admin());

-- create policy "disenos_authenticated_read" on storage.objects for select
--   using (bucket_id = 'disenos' and auth.uid() is not null);
-- create policy "disenos_write" on storage.objects for insert
--   with check (bucket_id = 'disenos' and can_write());

-- create policy "logos_public_read" on storage.objects for select
--   using (bucket_id = 'logos');
-- create policy "logos_admin_write" on storage.objects for insert
--   with check (bucket_id = 'logos' and is_admin());

-- =============================================================================
-- FIN DEL ESQUEMA
-- =============================================================================
