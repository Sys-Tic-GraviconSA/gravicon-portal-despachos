import { NextResponse, type NextRequest } from 'next/server'
import { adminSesion } from '@/lib/server/auth'
import { rest } from '@/lib/server/supabaseAuth'

// Accesos al portal (solo el administrador): resumen por cuenta, últimos eventos e intentos fallidos por IP.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface FilaResumen {
  usuario: string
  ultimo: string | null
  ultima_ip: string | null
  ultima_ciudad: string | null
  ultimo_pais: string | null
  entrada_anterior: string | null
  ip_anterior: string | null
  entradas_30d: number
  dias_activos_30d: number
  ips_30d: number
  fallidos_24h: number
  primera: string | null
}

interface Evento {
  id: number
  en: string
  usuario: string | null
  evento: string
  ip: string | null
  pais: string | null
  ciudad: string | null
  navegador: string | null
  detalle: string | null
}

export async function GET(req: NextRequest) {
  if (!(await adminSesion())) return NextResponse.json({ error: 'Solo el administrador puede ver esto' }, { status: 403 })
  const usuario = req.nextUrl.searchParams.get('usuario') ?? ''
  if (usuario && !UUID.test(usuario)) return NextResponse.json({ error: 'La cuenta no existe' }, { status: 404 })

  const columnas = 'id,en,usuario,evento,ip,pais,ciudad,navegador,detalle'
  // Las marcas de «uso» (cada 10 min) no van en la lista: su resumen es «último acceso»
  const filtro = usuario ? `&usuario=eq.${usuario}` : ''
  const hace24h = new Date(Date.now() - 24 * 3600_000).toISOString()
  try {
    const [resumen, eventos, fallidos] = await Promise.all([
      rest<FilaResumen[]>('rpc/portal_resumen_accesos', { metodo: 'POST', cuerpo: {} }),
      rest<Evento[]>(`portal_accesos?select=${columnas}&evento=neq.uso${filtro}&order=en.desc&limit=300`),
      rest<Pick<Evento, 'ip' | 'usuario' | 'en' | 'ciudad' | 'pais'>[]>(
        `portal_accesos?select=ip,usuario,en,ciudad,pais&evento=in.(fallido,codigo_fallido,limite)&en=gt.${encodeURIComponent(hace24h)}&order=en.desc&limit=5000`),
    ])
    // Intentos fallidos de las últimas 24 h agrupados por IP: muchos desde una IP = alguien probando contraseñas
    const porIp = new Map<string, { ip: string; intentos: number; cuentas: Set<string>; ultimo: string; lugar: string }>()
    for (const f of fallidos) {
      const ip = f.ip ?? '?'
      const g = porIp.get(ip) ?? { ip, intentos: 0, cuentas: new Set<string>(), ultimo: f.en, lugar: [f.ciudad, f.pais].filter(Boolean).join(', ') }
      g.intentos++
      if (f.usuario) g.cuentas.add(f.usuario)
      porIp.set(ip, g)
    }
    const alertas = [...porIp.values()].sort((a, b) => b.intentos - a.intentos).slice(0, 50)
      .map(g => ({ ...g, cuentas: [...g.cuentas] }))
    return NextResponse.json({ resumen, eventos, alertas })
  } catch (e) {
    console.error('admin accesos:', (e as Error).message)
    return NextResponse.json({ error: 'No se pudo leer el registro de accesos. ¿Ya corrió supabase/003_accesos.sql?' }, { status: 502 })
  }
}
