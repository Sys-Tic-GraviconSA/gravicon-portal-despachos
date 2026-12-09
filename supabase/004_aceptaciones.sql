-- Aceptación de los términos de uso y autorización de tratamiento de datos (correr después de 003_accesos.sql).
-- Es la prueba de la autorización previa, expresa e informada (Ley 1581 de 2012, Decreto 1377 de 2013, art. 7-8):
-- quién aceptó, qué versión de los textos, cuándo, desde qué IP y con qué navegador. No se borra mientras la cuenta exista.
-- Solo el servidor del portal la lee y escribe (llave de servicio): RLS activo y sin políticas.

create table if not exists public.portal_aceptaciones (
  id        bigint generated always as identity primary key,
  usuario   uuid not null references public.portal_usuarios (id) on delete cascade,
  version   text not null check (length(version) <= 40),
  en        timestamptz not null default now(),
  ip        text check (length(ip) <= 64),
  navegador text check (length(navegador) <= 300),
  unique (usuario, version)
);
create index if not exists portal_aceptaciones_usuario_idx on public.portal_aceptaciones (usuario, en desc);

alter table public.portal_aceptaciones enable row level security;
revoke all on public.portal_aceptaciones from anon, authenticated;

notify pgrst, 'reload schema';
