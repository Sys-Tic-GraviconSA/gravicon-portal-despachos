import 'server-only'
import { cookies } from 'next/headers'
import { COOKIE, DURACION_ADMIN_MS, DURACION_MS, crearSesion, leerSesion } from './sesion'
import { buscarUsuario, type Usuario } from './usuarios'
import { enProduccion } from './env'
import { origenPeticion, registrarUso } from './accesos'
import { aceptoVigente } from './aceptaciones'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const opciones = { httpOnly: true, secure: enProduccion, sameSite: 'strict' as const, path: '/' }

/**
 * Cuenta de la sesión actual aunque todavía no haya aceptado los términos (solo para /aceptar, el login y el logout).
 * Para todo lo demás use usuarioSesion().
 */
export async function sesionSinAceptar(): Promise<Usuario | null> {
  const s = leerSesion((await cookies()).get(COOKIE)?.value)
  if (!s || !UUID.test(s.id)) return null
  const u = await buscarUsuario(s.id)
  // Sesión emitida antes de un cambio de contraseña o de una desactivación: ya no sirve (1 s de margen de reloj entre servidores)
  if (!u || s.iat + 1_000 < u.sesionesDesde) return null
  // Administrador con una sesión que no se abrió con su código (p. ej. de cuando era cliente): vuelve a entrar
  if (u.esAdmin && !s.admin) return null
  await registrarUso(u.id).catch(() => {}) // para saber hace cuánto la usó (una marca cada 10 min)
  return u
}

/** Usuario de la sesión actual que ya aceptó los términos vigentes, o null. Los NIT salen de portal_usuarios, nunca de la petición. */
export async function usuarioSesion(): Promise<Usuario | null> {
  const u = await sesionSinAceptar()
  return u && (await aceptoVigente(u.id)) ? u : null
}

/** El administrador en sesión (PORTAL_ADMIN_EMAIL), o null. */
export async function adminSesion(): Promise<Usuario | null> {
  const u = await usuarioSesion()
  if (!u?.esAdmin) return null
  // Con PORTAL_ADMIN_IPS, una cookie de administrador robada no sirve desde otra red
  if (!ipAdminPermitida(await ipCliente())) return null
  return u
}

/**
 * PORTAL_ADMIN_IPS (opcional): IP o prefijos desde donde puede entrar el administrador, separados por coma.
 * Ej.: «190.85.12.34, 181.49.» (el prefijo termina en punto). Vacío = desde cualquier IP.
 */
export function ipAdminPermitida(ip: string): boolean {
  const lista = (process.env.PORTAL_ADMIN_IPS ?? '').split(',').map(x => x.trim()).filter(Boolean)
  if (!lista.length) return true
  return lista.some(p => (p.endsWith('.') || p.endsWith(':') ? ip.startsWith(p) : ip === p))
}

export async function abrirSesion(id: string, admin = false) {
  const duracion = admin ? DURACION_ADMIN_MS : DURACION_MS
  ;(await cookies()).set(COOKIE, crearSesion(id, duracion, admin), { ...opciones, maxAge: duracion / 1000 })
}

export async function cerrarSesion() {
  ;(await cookies()).set(COOKIE, '', { ...opciones, maxAge: 0 })
}

export async function ipCliente(): Promise<string> {
  return (await origenPeticion()).ip
}
