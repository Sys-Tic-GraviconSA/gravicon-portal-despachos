import { NextResponse, type NextRequest } from 'next/server'
import { rechazarPeticion } from '@/lib/server/peticion'
import { sesionSinAceptar } from '@/lib/server/auth'
import { guardarAceptacion } from '@/lib/server/aceptaciones'
import { VERSION_POLITICAS } from '@/lib/politicas'

/** La cuenta en sesión acepta los términos de uso y autoriza el tratamiento de sus datos (versión vigente). */
export async function POST(req: NextRequest) {
  const rechazo = rechazarPeticion(req)
  if (rechazo) return rechazo
  const u = await sesionSinAceptar().catch(() => null)
  if (!u) return NextResponse.json({ error: 'Sesión vencida' }, { status: 401 })
  const c = await req.json().catch(() => ({}))
  // Aceptación expresa: la casilla marcada y la versión que se le mostró (si cambió mientras leía, que lea la nueva)
  if (c?.acepto !== true) return NextResponse.json({ error: 'Marque la casilla para aceptar' }, { status: 400 })
  if (c?.version !== VERSION_POLITICAS) return NextResponse.json({ error: 'Los textos cambiaron. Recargue la página y léalos de nuevo.' }, { status: 409 })
  try {
    await guardarAceptacion(u.id)
  } catch (e) {
    console.error('aceptar:', (e as Error).message)
    return NextResponse.json({ error: 'No pudimos guardar su aceptación. Intente de nuevo en unos segundos.' }, { status: 503 })
  }
  return NextResponse.json({ ok: true, destino: u.esAdmin && !u.nits.length ? '/configuracion' : '/graficas' })
}
