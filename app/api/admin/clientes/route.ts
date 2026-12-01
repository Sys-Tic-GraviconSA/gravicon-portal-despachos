import { NextResponse } from 'next/server'
import { adminSesion } from '@/lib/server/auth'
import { clientesDespachos } from '@/lib/server/despachos'
import { clientesProgramacion } from '@/lib/server/programacion'

/** Lista de clientes (NIT y nombre de Novasoft) para el filtro «Cliente» del administrador. */
export async function GET() {
  if (!(await adminSesion())) return NextResponse.json({ error: 'Solo el administrador puede hacer esto' }, { status: 403 })
  try {
    const [desp, prog] = await Promise.all([clientesDespachos(), clientesProgramacion().catch(() => [])])
    const m = new Map<string, string>()
    for (const c of [...desp, ...prog]) if (!m.has(c.nit)) m.set(c.nit, c.nombre)
    const clientes = [...m].map(([nit, nombre]) => ({ nit, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    return NextResponse.json({ clientes })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'No se pudo leer la lista de clientes' }, { status: 502 })
  }
}
