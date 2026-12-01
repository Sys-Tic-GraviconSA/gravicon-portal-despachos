import 'server-only'
import { cookies, headers } from 'next/headers'
import { COOKIE, DURACION_MS, crearSesion, leerSesion } from './sesion'
import { buscarUsuario, type Usuario } from './usuarios'
import { enProduccion } from './env'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const opciones = { httpOnly: true, secure: enProduccion, sameSite: 'strict' as const, path: '/' }

/** Usuario de la sesión actual, o null. Los NIT salen de portal_usuarios, nunca de la petición. */
export async function usuarioSesion(): Promise<Usuario | null> {
  const s = leerSesion((await cookies()).get(COOKIE)?.value)
  if (!s || !UUID.test(s.id)) return null
  const u = await buscarUsuario(s.id)
  // Sesión emitida antes de un cambio de contraseña o de una desactivación: ya no sirve (1 s de margen de reloj entre servidores)
  if (!u || s.iat + 1_000 < u.sesionesDesde) return null
  return u
}

/** El administrador en sesión (PORTAL_ADMIN_EMAIL), o null. */
export async function adminSesion(): Promise<Usuario | null> {
  const u = await usuarioSesion()
  return u?.esAdmin ? u : null
}

export async function abrirSesion(id: string) {
  ;(await cookies()).set(COOKIE, crearSesion(id), { ...opciones, maxAge: DURACION_MS / 1000 })
}

export async function cerrarSesion() {
  ;(await cookies()).set(COOKIE, '', { ...opciones, maxAge: 0 })
}

export async function ipCliente(): Promise<string> {
  const h = await headers()
  return h.get('x-real-ip') || h.get('x-forwarded-for')?.split(',')[0].trim() || 'local'
}
