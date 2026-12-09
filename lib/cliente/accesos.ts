// Textos del registro de accesos para el panel del administrador.

export interface Resumen {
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

export interface EventoAcceso {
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

export interface AlertaIp {
  ip: string
  intentos: number
  cuentas: string[]
  ultimo: string
  lugar: string
}

/** «hace 5 min», «hace 3 h», «hace 2 días», o «nunca». */
export function hace(iso: string | null, ahora = Date.now()): string {
  if (!iso) return 'nunca'
  const s = Math.max(0, (ahora - Date.parse(iso)) / 1000)
  if (s < 60) return 'hace un momento'
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`
  const d = Math.floor(s / 86400)
  if (d < 60) return d === 1 ? 'hace 1 día' : `hace ${d} días`
  const m = Math.floor(d / 30)
  return m < 24 ? `hace ${m} meses` : `hace ${Math.floor(d / 365)} años`
}

/** Fecha y hora de Colombia: «09/12/2026 14:05». */
export const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

/** Cada cuánto entra, según los días con actividad de los últimos 30 días. */
export function cadaCuanto(diasActivos: number): string {
  if (!diasActivos) return 'sin uso en 30 días'
  if (diasActivos >= 20) return 'casi a diario'
  const cada = 30 / diasActivos
  return cada < 1.5 ? 'casi a diario' : `≈ cada ${Math.round(cada)} días`
}

/** «Chrome · Windows» a partir del user-agent. */
export function navegadorCorto(ua: string | null): string {
  if (!ua) return '—'
  const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /curl|python|wget|node|axios|go-http/i.test(ua) ? 'Programa (no navegador)' : 'Otro'
  const so = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : ''
  return so ? `${nav} · ${so}` : nav
}

export const lugar = (ciudad: string | null, pais: string | null) => [ciudad, pais].filter(Boolean).join(', ')

export const NOMBRE_EVENTO: Record<string, string> = {
  entrada: 'Entró',
  salida: 'Salió',
  fallido: 'Contraseña incorrecta',
  codigo_fallido: 'Código incorrecto',
  limite: 'Bloqueado por intentos',
  clave_cambiada: 'Cambió la contraseña',
  admin: 'Acción del administrador',
  uso: 'Usó el portal',
}

export const EVENTO_ALERTA = new Set(['fallido', 'codigo_fallido', 'limite'])
