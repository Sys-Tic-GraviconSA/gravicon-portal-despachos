import { NextResponse, type NextRequest } from 'next/server'
import { cerrarSesion } from '@/lib/server/auth'
import { rechazarPeticion } from '@/lib/server/peticion'

export async function POST(req: NextRequest) {
  // Otro sitio no puede cerrarle la sesión al cliente (logout CSRF); el cuerpo puede venir vacío
  const rechazo = rechazarPeticion(req, { json: false })
  if (rechazo) return rechazo
  await cerrarSesion()
  return NextResponse.json({ ok: true })
}
