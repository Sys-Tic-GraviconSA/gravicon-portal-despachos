import { createHmac, timingSafeEqual } from 'node:crypto'
import { env, enProduccion } from './env'

// En producción (HTTPS) el prefijo __Host- obliga a que la cookie sea Secure, de este mismo dominio y con Path=/
export const COOKIE = enProduccion ? '__Host-pcd_sesion' : 'pcd_sesion'
export const DURACION_MS = 8 * 60 * 60 * 1000
export const DURACION_ADMIN_MS = 2 * 60 * 60 * 1000 // el administrador vuelve a entrar (con su código) cada 2 horas

function secreto(): string {
  const s = env('SESSION_SECRET')
  if (s.length < 32) throw new Error('SESSION_SECRET debe tener al menos 32 caracteres')
  return s
}

const firma = (datos: string) => createHmac('sha256', secreto()).update(datos).digest('base64url')

/**
 * Token = base64url({u: id de la cuenta, iat, exp, a: 1 si entró como administrador, con su código}).firma. Los NIT no van en el token: se leen de portal_usuarios
 * en cada petición. `iat` permite anular las sesiones emitidas antes de un cambio de contraseña o una desactivación.
 */
export function crearSesion(id: string, duracionMs = DURACION_MS, admin = false): string {
  const ahora = Date.now()
  const datos = Buffer.from(JSON.stringify({ u: id, iat: ahora, exp: ahora + Math.min(duracionMs, DURACION_MS), ...(admin ? { a: 1 } : {}) })).toString('base64url')
  return `${datos}.${firma(datos)}`
}

export function leerSesion(token: string | undefined): { id: string; iat: number; admin: boolean } | null {
  if (!token) return null
  const partes = token.split('.')
  if (partes.length !== 2) return null
  const [datos, f] = partes
  if (!datos || !f) return null
  const esperada = Buffer.from(firma(datos))
  const recibida = Buffer.from(f)
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null
  try {
    const { u, iat, exp, a } = JSON.parse(Buffer.from(datos, 'base64url').toString())
    return typeof u === 'string' && typeof iat === 'number' && typeof exp === 'number' && exp > Date.now() ? { id: u, iat, admin: a === 1 } : null
  } catch {
    return null
  }
}
