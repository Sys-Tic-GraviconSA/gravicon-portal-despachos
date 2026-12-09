import { NextResponse, type NextRequest } from 'next/server'
import { cerrarSesion, sesionSinAceptar } from '@/lib/server/auth'
import { cerrarSesionesDe } from '@/lib/server/usuarios'
import { rechazarPeticion } from '@/lib/server/peticion'
import { registrar } from '@/lib/server/accesos'

export async function POST(req: NextRequest) {
  // Otro sitio no puede cerrarle la sesión al cliente (logout CSRF); el cuerpo puede venir vacío
  const rechazo = rechazarPeticion(req, { json: false })
  if (rechazo) return rechazo
  // Anula la sesión también en el servidor: una cookie copiada antes de salir ya no sirve.
  // Cierra las sesiones de la cuenta en todos los equipos (la cookie no guarda estado por sesión).
  const u = await sesionSinAceptar().catch(() => null)
  if (u) await registrar('salida', u.id)
  if (u) await cerrarSesionesDe(u.id).catch(e => console.error('logout: no se anularon las sesiones:', (e as Error).message))
  await cerrarSesion()
  return NextResponse.json({ ok: true })
}
