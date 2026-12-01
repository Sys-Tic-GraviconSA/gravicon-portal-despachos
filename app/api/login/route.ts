import { NextResponse, type NextRequest } from 'next/server'
import { buscarUsuario, normalizarCorreo, olvidarCache } from '@/lib/server/usuarios'
import { verificarClave } from '@/lib/server/supabaseAuth'
import { abrirSesion, ipCliente } from '@/lib/server/auth'
import { excedido, limpiar } from '@/lib/server/limite'

const QUINCE_MIN = 15 * 60_000

export async function POST(req: NextRequest) {
  // Solo JSON: un formulario de otro sitio no puede mandarlo (protección CSRF junto con SameSite=Strict)
  if (!req.headers.get('content-type')?.includes('application/json')) {
    return NextResponse.json({ error: 'Formato no válido' }, { status: 415 })
  }
  const cuerpo = await req.json().catch(() => ({}))
  const correo = normalizarCorreo(cuerpo?.correo).slice(0, 254)
  const clave = String(cuerpo?.clave ?? '').slice(0, 200)
  if (!correo || !clave) return NextResponse.json({ error: 'Escriba correo y contraseña' }, { status: 400 })

  const ip = await ipCliente()
  if ((await excedido(`ip:${ip}`, 20, QUINCE_MIN)) || (await excedido(`u:${correo}`, 8, QUINCE_MIN))) {
    return NextResponse.json({ error: 'Demasiados intentos. Espere 15 minutos e intente de nuevo.' }, { status: 429 })
  }

  let u
  try {
    const id = await verificarClave(correo, clave)
    u = id ? await buscarUsuario(id) : undefined
    if (id && !u) { // cuenta recién creada que aún no está en la lista guardada: se relee una vez
      olvidarCache()
      u = await buscarUsuario(id)
    }
  } catch (e) {
    console.error('login: no se pudo verificar en Supabase:', (e as Error).message)
    return NextResponse.json({ error: 'No pudimos conectarnos en este momento. Intente de nuevo en unos segundos.' }, { status: 503 })
  }
  if (!u) return NextResponse.json({ error: 'Correo o contraseña incorrectos' }, { status: 401 })

  await limpiar(`u:${correo}`)
  await abrirSesion(u.id)
  return NextResponse.json({ nombre: u.nombre, destino: u.esAdmin && !u.nits.length ? '/configuracion' : '/graficas' })
}
