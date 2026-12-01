import { createHash } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { usuarioSesion } from '@/lib/server/auth'
import { despachosDe } from '@/lib/server/despachos'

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
    // ETag con el contenido exacto de la respuesta: si el navegador ya tiene esta misma versión,
    // se responde 304 sin cuerpo (el refresco de cada minuto no vuelve a bajar todos los despachos)
    const cuerpo = JSON.stringify(await despachosDe(!u.esAdmin ? u.nits : cliente ? [cliente] : 'todos', desde || undefined, hasta || undefined))
    const etag = `"${createHash('sha1').update(cuerpo).digest('base64url')}"`
    const cabeceras = { ETag: etag, 'Cache-Control': 'private, no-cache' }
    if (req.headers.get('if-none-match') === etag) return new NextResponse(null, { status: 304, headers: cabeceras })
    return new NextResponse(cuerpo, { headers: { ...cabeceras, 'Content-Type': 'application/json; charset=utf-8' } })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'No se pudieron leer los despachos. Intente más tarde.' }, { status: 502 })
  }
}
