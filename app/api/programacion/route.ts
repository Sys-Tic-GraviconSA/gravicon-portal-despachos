import { NextResponse, type NextRequest } from 'next/server'
import { usuarioSesion } from '@/lib/server/auth'
import { programacionDe, tieneProgramacion } from '@/lib/server/programacion'

const FECHA = /^\d{4}-\d{2}-\d{2}$/

export async function GET(req: NextRequest) {
  const u = await usuarioSesion()
  if (!u) return NextResponse.json({ error: 'Sesión vencida' }, { status: 401 })
  const desde = req.nextUrl.searchParams.get('desde') ?? ''
  const hasta = req.nextUrl.searchParams.get('hasta') ?? ''
  // «cliente» (un NIT) solo lo usa el administrador para ver un cliente; a los demás se les ignora
  const cliente = (req.nextUrl.searchParams.get('cliente') ?? '').replace(/\D/g, '')
  if ((desde && !FECHA.test(desde)) || (hasta && !FECHA.test(hasta))) {
    return NextResponse.json({ error: 'Fecha no válida' }, { status: 400 })
  }
  try {
    // NIT y nombres salen de la cuenta en sesión (portal_usuarios), nunca de la petición
    // El administrador ve la de todos los clientes, o la del cliente que elija
    const alcance = !u.esAdmin ? { nits: u.nits, nombres: u.programacion, todo: false }
      : cliente ? { nits: [cliente], nombres: [], todo: false } : { nits: [], nombres: [], todo: true }
    const [programado, asignada] = await Promise.all([
      programacionDe(alcance, desde || undefined, hasta || undefined),
      tieneProgramacion(alcance),
    ])
    return NextResponse.json({ programado, asignada }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'No se pudo leer la programación. Intente más tarde.' }, { status: 502 })
  }
}
