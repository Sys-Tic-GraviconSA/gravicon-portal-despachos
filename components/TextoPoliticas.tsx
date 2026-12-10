import { RESPONSABLE, SOPORTE, URL_POLITICA_DATOS, VERSION_POLITICAS } from '@/lib/politicas'

// Términos de uso y Aviso de privacidad del Portal de Clientes de Despachos.
// Basado en la Política de Tratamiento de Datos Personales de Gravicon (F-154 v02, feb. 2026).
// Si cambia este texto, cambie VERSION_POLITICAS en lib/politicas.ts (todas las cuentas aceptan de nuevo).

export default function TextoPoliticas() {
  const r = RESPONSABLE
  return (
    <div className="politicas-texto">
      <p className="politicas-version">Versión {VERSION_POLITICAS}</p>

      <h2 id="terminos">Términos de uso del portal</h2>
      <ol>
        <li><strong>Qué es.</strong> El Portal de Clientes de Despachos de {r.nombre} muestra a cada cliente sus despachos de
          agregados y su programación. La información es de consulta: no reemplaza las remisiones, facturas ni demás
          documentos oficiales, que prevalecen en caso de diferencia.</li>
        <li><strong>Quién puede usarlo.</strong> Solo las personas autorizadas por la empresa cliente a las que Gravicon les creó
          una cuenta. La cuenta es personal e intransferible: no comparta su contraseña ni deje la sesión abierta en equipos
          de uso público.</li>
        <li><strong>Confidencialidad.</strong> Lo que ve en el portal es información comercial de su empresa y de Gravicon.
          Úsela solo para la relación comercial con Gravicon.</li>
        <li><strong>Usos prohibidos.</strong> Intentar ver información de otros clientes, probar contraseñas, evadir los
          controles de seguridad, sacar información en forma masiva con programas automáticos, o interferir con el
          funcionamiento del portal.</li>
        <li><strong>Seguridad y registro de actividad.</strong> Para proteger su cuenta y la información, el portal registra
          los inicios de sesión, los intentos fallidos y el uso (ver el Aviso de privacidad). Gravicon puede suspender o
          cerrar una cuenta y sus sesiones si detecta un uso indebido o un riesgo de seguridad.</li>
        <li><strong>Avise si algo anda mal.</strong> Si cree que alguien más conoce su contraseña o usó su cuenta, escriba a
          soporte, <a href={`mailto:${SOPORTE}`}>{SOPORTE}</a>: le cerramos las sesiones abiertas y le damos una contraseña temporal
          nueva, que el portal le pide cambiar al entrar.</li>
        <li><strong>Disponibilidad.</strong> Gravicon procura que el portal esté disponible, pero puede haber interrupciones
          por mantenimiento o fallas de terceros.</li>
        <li><strong>Cambios.</strong> Si estos términos o el aviso de privacidad cambian, el portal le pedirá aceptarlos de
          nuevo antes de seguir usándolo. Se rigen por las leyes de Colombia.</li>
      </ol>

      <h2 id="privacidad">Aviso de privacidad</h2>
      <p><strong>Responsable del tratamiento:</strong> {r.nombre}. {r.direccion}. Correo: <a href={`mailto:${r.correo}`}>{r.correo}</a>.
        Teléfono: {r.telefono}.</p>
      <p><strong>Datos que trata el portal:</strong> su nombre, correo electrónico y la empresa (NIT) a la que pertenece; y,
        cada vez que lo usa, la fecha y hora, la dirección IP, la ciudad y el país aproximados que se deducen de ella, y el
        tipo de navegador y equipo. También los intentos fallidos de inicio de sesión, los cambios de contraseña y la
        aceptación de estos textos. No se tratan datos sensibles.</p>
      <p><strong>Para qué:</strong> (1) verificar su identidad y darle acceso solo a la información de su empresa;
        (2) proteger las cuentas y la información: detectar y bloquear accesos no autorizados, intentos de adivinar
        contraseñas y otros fraudes; (3) llevar el registro y la auditoría de los accesos y de los cambios que hace el
        administrador; (4) atender sus solicitudes de soporte; y (5) cumplir obligaciones legales y atender
        requerimientos de autoridades.</p>
      <p><strong>Cuánto tiempo:</strong> el registro de accesos se conserva un año y luego se borra. Los datos de la cuenta y
        la prueba de esta autorización, mientras la cuenta exista y por el tiempo que exija la ley.</p>
      <p><strong>Quién más los procesa:</strong> los proveedores que alojan el portal y sus datos (servicios de nube como
        Vercel, Supabase y Google), como encargados del tratamiento y bajo las instrucciones de Gravicon. Sus servidores
        pueden estar fuera de Colombia; Gravicon exige que protejan los datos con medidas equivalentes.</p>
      <p><strong>Sus derechos:</strong> conocer, actualizar y rectificar sus datos; pedir prueba de esta autorización; ser
        informado del uso que se les da; revocar la autorización o pedir que se supriman cuando no exista un deber legal o
        contractual de conservarlos; acceder a ellos gratis; y presentar quejas ante la Superintendencia de Industria y
        Comercio. Para ejercerlos, escriba a <a href={`mailto:${r.correo}`}>{r.correo}</a>. Las consultas se atienden en
        máximo 10 días hábiles y los reclamos en máximo 15 días hábiles.</p>
      <p>Revocar la autorización implica cerrar la cuenta del portal, porque sin estos datos no es posible darle acceso de
        forma segura.</p>
      <p>La Política de Tratamiento de Datos Personales completa de Gravicon (F-154) está en{' '}
        <a href={URL_POLITICA_DATOS} target="_blank" rel="noopener noreferrer">gravicon.com.co</a>.</p>
    </div>
  )
}
