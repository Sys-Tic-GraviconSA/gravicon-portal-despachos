import { NextResponse, type NextRequest } from 'next/server'
import { rechazarPeticion } from '@/lib/server/peticion'
import { buscarUsuario, cerrarSesionesDe, idPorCorreo, normalizarCorreo, olvidarCache } from '@/lib/server/usuarios'
import { registrar } from '@/lib/server/accesos'
import { aceptoVigente } from '@/lib/server/aceptaciones'
import { ponerClaveAuth, verificarClave } from '@/lib/server/supabaseAuth'
import { abrirSesion, ipAdminPermitida, ipCliente } from '@/lib/server/auth'
import { excedido, limpiar } from '@/lib/server/limite'
import { errorClave } from '@/lib/server/claves'

const QUINCE_MIN = 15 * 60_000

export async function POST(req: NextRequest) {
  // Mismo origen, solo JSON y cuerpo pequeño (protección CSRF junto con SameSite=Strict)
  const rechazo = rechazarPeticion(req)
  if (rechazo) return rechazo
  const cuerpo = await req.json().catch(() => ({}))
  const correo = normalizarCorreo(cuerpo?.correo).slice(0, 254)
  const clave = String(cuerpo?.clave ?? '').slice(0, 200)
  const nueva = cuerpo?.nueva === undefined ? '' : String(cuerpo.nueva).slice(0, 200)
  if (!correo || !clave) return NextResponse.json({ error: 'Escriba correo y contraseña' }, { status: 400 })

  const ip = await ipCliente()
  if ((await excedido(`ip:${ip}`, 20, QUINCE_MIN)) || (await excedido(`u:${correo}`, 8, QUINCE_MIN))) {
    await registrar('limite', await idPorCorreo(correo), 'inicio de sesión')
    return NextResponse.json({ error: 'Demasiados intentos. Espere 15 minutos e intente de nuevo.' }, { status: 429 })
  }

  let u, cambiarClave = false
  try {
    const v = await verificarClave(correo, clave)
    const id = v?.id
    cambiarClave = !!v?.cambiarClave
    u = id ? await buscarUsuario(id) : undefined
    if (id && !u) { // cuenta recién creada que aún no está en la lista guardada: se relee una vez
      olvidarCache()
      u = await buscarUsuario(id)
    }
  } catch (e) {
    console.error('login: no se pudo verificar en Supabase:', (e as Error).message)
    return NextResponse.json({ error: 'No pudimos conectarnos en este momento. Intente de nuevo en unos segundos.' }, { status: 503 })
  }
  if (!u) {
    // A quién iba el intento (si el correo es de una cuenta); de un correo desconocido no se guarda nada
    await registrar('fallido', await idPorCorreo(correo), 'contraseña incorrecta o cuenta inactiva')
    return NextResponse.json({ error: 'Correo o contraseña incorrectos' }, { status: 401 })
  }

  // Administrador desde una red no permitida: la misma respuesta que una contraseña mala, antes de cualquier otro paso
  if (u.esAdmin && !ipAdminPermitida(ip)) {
    await registrar('fallido', u.id, `administrador desde una IP no permitida (PORTAL_ADMIN_IPS)`)
    return NextResponse.json({ error: 'Correo o contraseña incorrectos' }, { status: 401 })
  }

  // Contraseña temporal: no se abre sesión hasta que ponga una propia
  if (cambiarClave) {
    if (!nueva) return NextResponse.json({ error: 'Su contraseña es temporal. Cree una contraseña nueva para continuar.', pideNueva: true }, { status: 401 })
    const mal = errorClave(nueva, correo) || (nueva === clave ? 'La contraseña nueva debe ser distinta de la temporal' : '')
    if (mal) return NextResponse.json({ error: mal, pideNueva: true }, { status: 400 })
  }

  if (cambiarClave) {
    try {
      await ponerClaveAuth(u.id, nueva, false)
    } catch (e) {
      console.error('login: no se pudo cambiar la contraseña temporal:', (e as Error).message)
      return NextResponse.json({ error: 'No pudimos guardar la contraseña nueva. Intente de nuevo en unos minutos.', pideNueva: true }, { status: 503 })
    }
    await registrar('clave_cambiada', u.id, 'cambió la contraseña temporal')
    await cerrarSesionesDe(u.id).catch(e => console.error('login: no se cerraron las sesiones anteriores:', (e as Error).message))
  }

  await limpiar(`u:${correo}`)
  await abrirSesion(u.id, u.esAdmin)
  await registrar('entrada', u.id)
  // Sin aceptar los términos vigentes va primero a /aceptar
  const acepto = await aceptoVigente(u.id).catch(() => false)
  return NextResponse.json({ nombre: u.nombre, destino: !acepto ? '/aceptar' : u.esAdmin && !u.nits.length ? '/configuracion' : '/graficas' })
}
