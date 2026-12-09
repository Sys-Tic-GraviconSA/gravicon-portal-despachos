import 'server-only'
import { env } from './env'
import { rest } from './supabaseAuth'

// Cuentas del portal: tabla portal_usuarios del Supabase del portal (supabase/001_portal_usuarios.sql).
// El correo y la contraseña están en Supabase Auth; aquí va lo que ve cada cuenta:
//   nits: uno o varios NIT del cliente (solo dígitos, sin dígito de verificación).
//   programacion: respaldo, nombres exactos del cliente en la programación de Zoho (ver programacion.ts).
// Solo los administradores (PORTAL_ADMIN_EMAIL, uno o varios) crean y cambian cuentas, desde /admin.

export interface Usuario {
  id: string
  correo: string
  nombre: string
  nits: string[]
  programacion: string[]
  activo: boolean
  creado: string
  esAdmin: boolean
  sesionesDesde: number // ms: las sesiones emitidas antes no sirven
}

interface FilaUsuario {
  id: string
  correo: string
  nombre: string
  nits: string[] | null
  programacion: string[] | null
  activo: boolean
  creado: string
  sesiones_desde: string
}

export const normalizarNit = (v: unknown) => String(v ?? '').replace(/\D/g, '')
export const normalizarCorreo = (v: unknown) => String(v ?? '').trim().toLowerCase()
export const correoValido = (c: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) && c.length <= 254

/**
 * Administradores del portal: PORTAL_ADMIN_EMAIL, uno o varios correos separados por coma.
 * Cada uno tiene su secreto TOTP, derivado de PORTAL_ADMIN_TOTP_SECRET y de su correo (lib/server/totp.ts).
 */
export const correosAdmin = () => env('PORTAL_ADMIN_EMAIL').split(',').map(normalizarCorreo).filter(Boolean)
export const correoAdmin = () => correosAdmin()[0]
export const esCorreoAdmin = (correo: string) => correosAdmin().includes(normalizarCorreo(correo))

const aUsuario = (f: FilaUsuario): Usuario => ({
  id: f.id,
  correo: f.correo,
  nombre: f.nombre,
  nits: (f.nits ?? []).map(normalizarNit).filter(Boolean),
  programacion: (f.programacion ?? []).map(x => x.trim()).filter(Boolean),
  activo: f.activo,
  creado: f.creado,
  esAdmin: esCorreoAdmin(f.correo),
  sesionesDesde: Date.parse(f.sesiones_desde) || 0,
})

let cache: { exp: number; leido: number; datos: Map<string, Usuario> } | null = null
const VIEJA_MAX_MS = 5 * 60_000 // con Supabase caído, la lista guardada sirve como mucho 5 min (después se niega el acceso)
const TTL_MS = 60_000 // desactivar una cuenta tarda como mucho 1 minuto en aplicar (el bloqueo en Auth es inmediato)

export function olvidarCache() {
  cache = null
}

/** Todas las cuentas, por id. */
export async function usuarios(): Promise<Map<string, Usuario>> {
  if (cache && cache.exp > Date.now()) return cache.datos
  let filas: FilaUsuario[]
  try {
    filas = await rest<FilaUsuario[]>('portal_usuarios?select=id,correo,nombre,nits,programacion,activo,creado,sesiones_desde&order=nombre')
  } catch (e) {
    // Supabase no respondió un momento: se sigue con la última lista leída, si la hay.
    if (cache && Date.now() - cache.leido < VIEJA_MAX_MS) {
      console.error('usuarios: no se pudo releer, uso la lista anterior:', (e as Error).message)
      cache.exp = Date.now() + 15_000
      return cache.datos
    }
    throw e
  }
  const datos = new Map(filas.map(f => [f.id, aUsuario(f)]))
  cache = { exp: Date.now() + TTL_MS, leido: Date.now(), datos }
  return datos
}

/** Cierra todas las sesiones abiertas de la cuenta (cambio de contraseña, desactivación). */
export async function cerrarSesionesDe(id: string): Promise<void> {
  await rest(`portal_usuarios?id=eq.${encodeURIComponent(id)}`, {
    metodo: 'PATCH', prefer: 'return=minimal', cuerpo: { sesiones_desde: new Date().toISOString() },
  })
  olvidarCache()
}

/** Id de la cuenta con ese correo (para anotar a quién iban los intentos fallidos), o null. */
export async function idPorCorreo(correo: string): Promise<string | null> {
  try {
    for (const u of (await usuarios()).values()) if (u.correo === correo) return u.id
  } catch {}
  return null
}

/** Cuenta que puede entrar: activa y con NIT asignados, o el administrador. */
export async function buscarUsuario(id: string): Promise<Usuario | undefined> {
  const u = (await usuarios()).get(id)
  return u && u.activo && (u.nits.length > 0 || u.esAdmin) ? u : undefined
}
