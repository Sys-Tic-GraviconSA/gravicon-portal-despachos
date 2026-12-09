import 'server-only'
import { NextResponse, type NextRequest } from 'next/server'

const MAX_BYTES = 16 * 1024 // ningún formulario del portal manda más de unos cientos de bytes

/**
 * Revisa una petición que cambia algo (POST/PATCH). Devuelve la respuesta de error, o null si pasa.
 * - Origin: el navegador lo manda siempre en POST/PATCH; debe ser este mismo sitio. Junto con
 *   SameSite=Strict y el Content-Type JSON cierra la puerta a CSRF.
 * - Content-Type JSON (si `json`): un formulario HTML de otro sitio no puede mandarlo.
 * - Tamaño: corta cuerpos grandes antes de leerlos.
 */
export function rechazarPeticion(req: NextRequest, { json = true } = {}): NextResponse | null {
  const origen = req.headers.get('origin')
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  let mismoSitio = false
  try {
    mismoSitio = !!origen && !!host && new URL(origen).host === host
  } catch {}
  if (!mismoSitio) return NextResponse.json({ error: 'Origen no permitido' }, { status: 403 })
  if (json && !req.headers.get('content-type')?.includes('application/json')) {
    return NextResponse.json({ error: 'Formato no válido' }, { status: 415 })
  }
  // Sin Content-Length (envío por partes) no se puede saber el tamaño antes de leer: se rechaza
  const largo = req.headers.get('content-length')
  if (json && largo === null) return NextResponse.json({ error: 'Falta Content-Length' }, { status: 411 })
  if (Number(largo ?? 0) > MAX_BYTES) {
    return NextResponse.json({ error: 'Petición demasiado grande' }, { status: 413 })
  }
  return null
}
