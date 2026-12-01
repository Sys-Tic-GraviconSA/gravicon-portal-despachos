-- Cuentas del Portal de Clientes de Despachos (reemplaza la pestaña "Usuarios" de Google Sheets).
-- Correr una vez en el SQL Editor del proyecto Supabase del portal (AUTH_SUPABASE_URL).
--
-- La contraseña y el correo viven en Supabase Auth (auth.users). Esta tabla guarda lo que ve cada
-- cuenta. Solo el servidor del portal la lee y escribe, con la llave de servicio: RLS activo y sin
-- políticas, así que la llave anon/publishable no puede leerla ni cambiarla.

create table if not exists public.portal_usuarios (
  id           uuid primary key references auth.users (id) on delete cascade,
  correo       text not null unique check (correo = lower(correo)),
  nombre       text not null,
  nits         text[] not null default '{}',   -- NIT sin dígito de verificación, solo dígitos
  programacion text[] not null default '{}',   -- respaldo: nombres exactos de la programación de Zoho
  activo       boolean not null default true,
  creado       timestamptz not null default now(),
  creado_por   text,
  actualizado  timestamptz not null default now()
);

comment on table public.portal_usuarios is
  'Cuentas del Portal de Clientes de Despachos. Solo las crea el administrador (PORTAL_ADMIN_EMAIL) desde /admin.';

alter table public.portal_usuarios enable row level security;
revoke all on public.portal_usuarios from anon, authenticated;

create or replace function public.portal_usuarios_actualizado() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.actualizado := now();
  return new;
end;
$$;

drop trigger if exists portal_usuarios_actualizado on public.portal_usuarios;
create trigger portal_usuarios_actualizado before update on public.portal_usuarios
  for each row execute function public.portal_usuarios_actualizado();

notify pgrst, 'reload schema';
