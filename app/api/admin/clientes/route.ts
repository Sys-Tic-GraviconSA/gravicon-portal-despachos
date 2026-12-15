import { NextResponse, type NextRequest } from 'next/server'
import { adminSesion } from '@/lib/server/auth'
import { clientesDespachos } from '@/lib/server/despachos'
import { clientesProgramacion } from '@/lib/server/programacion'

const FECHA = /^\d{4}-\d{2}-\d{2}$/

/** Clientes con datos para los filtros puestos (?desde&hasta&planta&material): filtro «Cliente» del administrador. */
export async function GET(req: NextRequest) {
  if (!(await adminSesion())) return NextResponse.json({ error: 'Solo el administrador puede hacer esto' }, { status: 403 })
  const p = req.nextUrl.searchParams
  const fecha = (k: string) => { const v = p.get(k) ?? ''; return FECHA.test(v) ? v : '' }
  const q = { desde: fecha('desde'), hasta: fecha('hasta'), plantas: p.getAll('planta'), materiales: p.getAll('material') }
  try {
    const [desp, prog] = await Promise.all([clientesDespachos(q), clientesProgramacion(q).catch(() => [])])
    const m = new Map<string, string>()
    for (const c of [...desp, ...prog]) if (!m.has(c.nit)) m.set(c.nit, c.nombre)
    const clientes = [...m].map(([nit, nombre]) => ({ nit, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    return NextResponse.json({ clientes })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'No se pudo leer la lista de clientes' }, { status: 502 })
  }
}
