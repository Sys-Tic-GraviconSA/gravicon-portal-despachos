import { NextResponse, type NextRequest } from 'next/server'
import { cerrarSesionesDe, correoValido, normalizarCorreo } from '@/lib/server/usuarios'
import { cambiarClaveConCodigo } from '@/lib/server/supabaseAuth'
import { cerrarSesion, ipCliente } from '@/lib/server/auth'
import { excedido, limpiar } from '@/lib/server/limite'
import { errorClave } from '@/lib/server/claves'

const QUINCE_MIN = 15 * 60_000

/** Paso 2: verifica el código del correo y pone la contraseña nueva. */
export async function POST(req: NextRequest) {
  if (!req.headers.get('content-type')?.includes('application/json')) {
    return NextResponse.json({ error: 'Formato no válido' }, { status: 415 })
  }
  const cuerpo = await req.json().catch(() => ({}))
  const correo = normalizarCorreo(cuerpo?.correo).slice(0, 254)
  const codigo = String(cuerpo?.codigo ?? '').replace(/\D/g, '').slice(0, 10)
  const clave = String(cuerpo?.clave ?? '')
  if (!correoValido(correo)) return NextResponse.json({ error: 'Escriba un correo válido' }, { status: 400 })
  if (codigo.length < 6) return NextResponse.json({ error: 'Escriba el código que le llegó al correo' }, { status: 400 })
  const malClave = errorClave(clave)
  if (malClave) return NextResponse.json({ error: malClave }, { status: 400 })

  const ip = await ipCliente()
  if ((await excedido(`cambiar-ip:${ip}`, 20, QUINCE_MIN)) || (await excedido(`cambiar:${correo}`, 5, QUINCE_MIN))) {
    return NextResponse.json({ error: 'Demasiados intentos. Espere 15 minutos y pida un código nuevo.' }, { status: 429 })
  }
  let id
  try {
    id = await cambiarClaveConCodigo(correo, codigo, clave)
  } catch (e) {
    console.error('cambiar clave:', (e as Error).message)
    return NextResponse.json({ error: 'No pudimos cambiar la contraseña en este momento. Intente de nuevo en unos minutos.' }, { status: 503 })
  }
  if (!id) return NextResponse.json({ error: 'El código no es válido o ya venció. Pida uno nuevo.' }, { status: 400 })

  // La contraseña cambió: se cierran las sesiones abiertas en cualquier equipo
  await cerrarSesionesDe(id).catch(e => console.error('cambiar clave: no se cerraron las sesiones:', (e as Error).message))
  await limpiar(`cambiar:${correo}`)
  await limpiar(`u:${correo}`)
  await cerrarSesion() // que vuelva a entrar con la contraseña nueva
  return NextResponse.json({ ok: true })
}
