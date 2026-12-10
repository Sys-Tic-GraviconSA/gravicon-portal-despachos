# Estado del portal de despachos — 9 de diciembre de 2026

## Lo que se hizo

### Portal (código)
- **Administradores**
  - Cuentas creadas para jaime.cortes, sistemas.gestion y asistentedegestion (@gravicon.com.co), que pueden crear usuarios.
  - Los administradores ahora están en la tabla `portal_usuarios` (columna `es_admin`). Se dan y se quitan desde Configuración → Usuarios, sin tocar Vercel.
  - Sin segundo factor (2FA): se quitó el 9 de diciembre por pedido del usuario. Los administradores entran con contraseña, solo desde las IP de `PORTAL_ADMIN_IPS`.
  - Una sesión abierta como cliente nunca sirve como sesión de administrador.
  - A los administradores fijos (`PORTAL_ADMIN_EMAIL`) no se les puede quitar el rol desde el portal, y nadie puede quitárselo a sí mismo.
- **Contraseñas**
  - Contraseña temporal con cambio obligatorio al primer ingreso.
  - Política fuerte: 12 caracteres o más, mayúscula, minúscula, número y símbolo. Rechaza secuencias como `1234`, repeticiones, palabras comunes y partes del correo.
- **Configuración → Usuarios**
  - Formulario de cuenta en ventana, con explicación en cada campo y elección de tipo: Cliente o Administrador.
  - Tabla sin scroll, con menú «Acciones».
  - Botones y etiquetas en gris, sin bordes.
- **Remisiones y Programación**
  - Selector de columnas: elegir cuáles ver y descargar, y en qué orden.
  - Se guarda en el navegador.
- **Diseño**
  - Siempre entra en modo claro.
  - Pie nuevo en el login.
  - Arreglo de las esquinas de la caja de contraseña.
  - Todo el portal responsive: celular, tablet y escritorio.
- **App instalable (PWA):** manifest, íconos y service worker. Solo se registra en producción.
- **Revisión de seguridad:** sin hallazgos críticos ni graves. Se corrigieron 3 detalles menores (código 2FA por administrador, IP permitida antes de pedir la contraseña nueva, error engañoso al cambiar la contraseña) y el arrastre de columnas en Firefox.
- **Robustez:** si falta la columna `es_admin`, el portal sigue funcionando con los administradores de `PORTAL_ADMIN_EMAIL`.

### Datos
- Hoja de despachos y programación de Zoho actualizadas.
- Concretos Argos y Ragos Argos se cuentan como Cementos Argos.
- Informe de los clientes grandes que no están en el portal. Los contactos quedaron incompletos.

### Cargas automáticas (cron en este equipo)
| Carga | Frecuencia | Registro |
|---|---|---|
| Novasoft → hoja Despachos | cada 1 min 30 s; carga completa a las 12 am | `novasoft_reportes/logs/actualizar_despachos.log` |
| Zoho Creator → Supabase, y bot de NIT si hubo cambios | cada 30 min | `novasoft_reportes/logs/actualizar_programacion.log` |

- `sync_zoho_programacion.mjs` reemplaza la sincronización de Zoho (Deluge), que estaba rota desde el 1 de diciembre.
- Las cargas viven en `~/Documentos/pc-empresa/Documentos/Proyectos Gravicon/novasoft_reportes`, que no está en git.

## Lo que falta

### Para dejar producción al día
- Hecho el 9 de diciembre: columnas `es_admin` y `totp_secreto` en Supabase, los 4 administradores marcados, código sin uso eliminado y push a `main`.
- **Remisión:** el campo «Cliente» y la firma muestran el nombre del cliente en Novasoft, ya no el nombre de la cuenta que abrió la sesión.
- **Contraseñas temporales:** enviar el WhatsApp a los administradores y luego borrar `~/claves-temporales-portal.txt`.
- Hecho el 10 de diciembre: contraseñas solo temporales. El administrador crea la cuenta o pone una «Nueva contraseña temporal»; al entrar, la persona crea la suya. Se quitó la recuperación con código por correo (`/recuperar`, `/api/clave/*`); quien la olvide escribe a soporte (sys.tic@gravicon.com.co). Términos en ventana y versión `2026-12-10`: todas las cuentas los aceptan de nuevo. Manual en `docs/manual-crear-cuenta/`.

### Pendientes de decisión o de otra persona
- **Novasoft:** agregar `e_mail` y `ter_telefono` a la consulta UTER para completar los contactos del informe. Necesita permiso, porque Novasoft es solo lectura.
- **CARLOS PARDO:** reasignar 7 registros de «CARLOS PARDO» a Coninsa SAS (NIT 890911431). Está ofrecido, sin respuesta.
- **Zoho:** arreglar la llave del Deluge de sincronización, o dejarlo apagado ahora que la reemplaza el cron.
- **PC viejo de la empresa:** no correr ahí las mismas cargas, porque cada una cierra la sesión de Novasoft de la otra.
- **Bot:** agregar una regla para Concretos Argos.
- **Pie del login:** confirmar la razón social exacta.
- **Supabase:** activar «Leaked password protection».
- **Vercel:**
  - Revisar el plan: Hobby no es para uso comercial.
  - Marcar como Sensitive las llaves de servicio, `GOOGLE_SA_JSON` y `SESSION_SECRET`.
  - Proteger los despliegues de prueba.
- **Este equipo** debe seguir prendido para que corran las cargas automáticas.
