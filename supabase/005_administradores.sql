-- Administradores en la tabla: se dan y se quitan desde Configuración → Usuarios, sin tocar Vercel.
-- PORTAL_ADMIN_EMAIL (opcional) sigue sirviendo para los administradores fijos, que no se pueden quitar desde el portal.
--
-- totp_secreto: secreto del segundo factor (app de autenticación) de cada administrador, en base32. Lo genera el
-- servidor al dar el rol o al pedir un código nuevo. La tabla ya tiene RLS sin políticas y sin permisos para anon
-- ni authenticated (001_portal_usuarios.sql): solo la llave de servicio lo lee.

alter table public.portal_usuarios
  add column if not exists es_admin boolean not null default false,
  add column if not exists totp_secreto text check (totp_secreto ~ '^[A-Z2-7]{32}$');

notify pgrst, 'reload schema';
