# Portal de clientes · Mis despachos

Cada cliente de Gravicon entra con su correo y contraseña y ve **solo sus despachos** de
agregados (Cuncía, Acacías, Usme) y su programación. El administrador (`PORTAL_ADMIN_EMAIL`) ve
todos los clientes, con un filtro «Cliente», y crea las cuentas en ⚙ → Usuarios.

- **Stack:** Next.js 16 (App Router) + React 19, desplegable en Vercel.
- **Despachos:** pestaña `Despachos` del libro "Portal_Despachos Gravicon", que llena
  `novasoft_reportes/actualizar_despachos.sh` (12 am completo; cada 1 min 30 s los últimos 2 días).
- **Programación:** tabla `registros_zoho_creator_programacion_agregados` del Supabase de Gravicon-Vision
  (`SUPABASE_*`). El bot `novasoft-api clientes-programacion` (cada 2 min) relaciona cada nombre escrito en Zoho con el
  NIT de Novasoft (`nit_cliente_bot`); cada cuenta ve las filas de sus NIT.
- **Cuentas:** Supabase propio del portal (`AUTH_SUPABASE_*`): correo y contraseña en Supabase Auth, y lo que
  ve cada cuenta en la tabla `portal_usuarios` (`supabase/001_portal_usuarios.sql`).

## Seguridad

- El NIT nunca viaja desde el navegador: el servidor lo toma de la cuenta en sesión y filtra ahí. El parámetro
  `cliente` solo lo acepta para el administrador; a los demás se les ignora.
- Al cliente solo le llegan: fecha, remisión, planta, ítem, producto, familia, cantidad, unidad, placa,
  título minero. Precio, valor, Observación, Ficha, Transportador, forma de pago, centro de costo, etc.
  no salen del servidor: el portal no muestra costos. De la programación nunca sale el nombre escrito en Zoho ni quién la registró.
- Contraseñas en Supabase Auth (bcrypt). Mínimo 12 caracteres con mayúsculas, minúsculas, números y símbolo. Al crear
  la cuenta, el portal genera una **contraseña temporal** que se muestra una sola vez al administrador para que se la
  entregue al cliente; al entrar con ella, el portal obliga a cambiarla por una propia. No hay recuperación por correo:
  para cambiar u olvidar la contraseña el cliente escribe a soporte, y un administrador le pone otra temporal en
  Configuración → Usuarios → Acciones → «Nueva contraseña temporal» (cierra sus sesiones abiertas).
- Sesión propia en cookie `HttpOnly`, `Secure`, `SameSite=Strict` (en producción `__Host-`), firmada con HMAC,
  8 horas. Cambiar la contraseña, desactivar la cuenta o cerrar sesión anula todas sus sesiones abiertas (una cookie
  copiada antes ya no sirve).
- Los administradores se dan y se quitan en Configuración → Usuarios («Hacer administrador», «Quitar administrador»).
  Cada uno entra con contraseña **y** el código de 6 dígitos de una app de autenticación; su secreto se guarda en la
  tabla y el QR se muestra una sola vez al dar el rol o con «Código nuevo» (si nadie puede entrar:
  `npm run cliente -- totp CORREO`). Una sesión abierta como cliente nunca sirve como administrador. Un código usado
  no sirve otra vez.
  Su sesión dura 2 horas. Con `PORTAL_ADMIN_IPS` solo puede entrar (y usar su cookie) desde esas IP.
- Registro de accesos (`portal_accesos`, `supabase/003_accesos.sql`): entradas, salidas, intentos fallidos,
  bloqueos por intentos, cambios de contraseña y acciones del administrador, con IP, ciudad, país y navegador.
  En Configuración el administrador ve, por cuenta, hace cuánto entró, desde qué IP, cada cuánto entra
  (días con uso en los últimos 30), su historial, los intentos fallidos por IP de las últimas 24 horas y su
  propio ingreso anterior. Puede cerrar las sesiones de cualquier cuenta. Se borra lo que tenga más de un año.
- Términos de uso y Aviso de privacidad (`components/TextoPoliticas.tsx`, públicos en `/politicas`), basados en la
  Política de Tratamiento de Datos F-154 de Gravicon. Cada cuenta debe aceptarlos (casilla sin marcar) antes de ver
  nada; la prueba queda en `portal_aceptaciones` (`supabase/004_aceptaciones.sql`): quién, versión, fecha, IP y
  navegador. Al cambiar el texto, cambie `VERSION_POLITICAS` en `lib/politicas.ts` y todos aceptan de nuevo.
  El texto debe revisarlo el área jurídica de Gravicon antes de publicar.
- Límite de intentos (login, códigos, cambio de contraseña) por IP y por correo, guardado en Supabase
  (`portal_intento`) para que valga entre instancias de Vercel; las claves se guardan cifradas (sha256).
- Las tablas del Supabase del portal tienen RLS sin políticas: solo el servidor (llave de servicio) las usa.
- Las peticiones que cambian algo deben venir del mismo origen (`Origin`), en JSON y de menos de 16 KB
  (`lib/server/peticion.ts`); junto con `SameSite=Strict`, protege de CSRF.
- CSP con nonce por petición (`proxy.ts`): solo corren los scripts del propio portal. Cabeceras: HSTS, `X-Frame-Options: DENY`, COOP/CORP, `nosniff`, `noindex`.

## Desarrollo

```bash
cp .env.example .env.local   # completar
npm install
npm run dev                  # http://localhost:3100
```

Primera vez en un proyecto Supabase nuevo: correr `supabase/001_portal_usuarios.sql` y
`supabase/002_seguridad.sql`, `supabase/003_accesos.sql` y `supabase/004_aceptaciones.sql`, luego `npm run cliente -- crear-admin` y `npm run cliente -- clave-temporal CORREO` para cada administrador.

```bash
npm run cliente -- buscar ARGOS          # NIT tal como está en Despachos
npm run cliente -- nombres ARGOS         # nombres con que aparece en la programación de Zoho
```

## Despliegue en Vercel

Variables (Production), ver `.env.example`:

| Variable | Qué es |
| --- | --- |
| `SPREADSHEET_DESPACHOS_AGREGADOS`, `HOJA_DESPACHOS_AGREGADOS` | Libro y pestaña de despachos |
| `GOOGLE_SA_JSON` | Contenido del JSON de la cuenta de servicio de Google |
| `SESSION_SECRET` | `openssl rand -base64 48`, uno nuevo para producción |
| `CACHE_TTL` | Segundos entre revisiones de la pestaña Despachos (default 30) |
| `SUPABASE_PROGRAMACION_AGREGADOS_URL`, `SUPABASE_PROGRAMACION_AGREGADOS_SERVICE_ROLE_KEY` | Supabase de Gravicon-Vision (programación) |
| `AUTH_SUPABASE_URL`, `AUTH_SUPABASE_ANON_KEY`, `AUTH_SUPABASE_SERVICE_ROLE_KEY` | Supabase del portal (cuentas) |
| `PORTAL_ADMIN_EMAIL` | Opcional: administradores fijos, separados por coma (los demás están en la tabla) |
| `PORTAL_ADMIN_TOTP_SECRET` | Opcional: secreto maestro de respaldo para administradores sin código propio en la tabla |
| `PORTAL_ADMIN_IPS` | Opcional: IP o prefijos (`181.49.`) desde donde puede entrar el administrador |

En el Supabase del portal (Authentication): desactivar «Allow new users to sign up», poner `{{ .Token }}` en
la plantilla Magic Link, configurar SMTP propio y activar la protección de contraseñas filtradas.
