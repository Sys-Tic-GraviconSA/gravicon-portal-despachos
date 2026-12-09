import 'server-only'
import { env } from './env'
import { rest } from './supabaseAuth'

// Cuentas del portal: tabla portal_usuarios del Supabase del portal (supabase/001_portal_usuarios.sql).
// El correo y la contraseña están en Supabase Auth; aquí va lo que ve cada cuenta:
//   nits: uno o varios NIT del cliente (solo dígitos, sin dígito de verificación).
//   programacion: respaldo, nombres exactos del cliente en la programación de Zoho (ver programacion.ts).
// Solo los administradores crean y cambian cuentas, desde Configuración. Administrador = es_admin en la tabla
// (se da y se quita desde el portal) o un correo de PORTAL_ADMIN_EMAIL (administrador fijo, no se quita desde el portal).

export interface Usuario {
  id: string
  correo: string
  nombre: string
  nits: string[]
  programacion: string[]
  activo: boolean
  creado: string
  esAdmin: boolean
  adminFijo: boolean // en PORTAL_ADMIN_EMAIL: no se le puede quitar el rol desde el portal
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
  es_admin: boolean | null
}

export const normalizarNit = (v: unknown) => String(v ?? '').replace(/\D/g, '')
export const normalizarCorreo = (v: unknown) => String(v ?? '').trim().toLowerCase()
export const correoValido = (c: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) && c.length <= 254

/**
 * Administradores fijos: PORTAL_ADMIN_EMAIL (opcional), correos separados por coma. Los demás administradores
 * están marcados en la tabla (es_admin). Cada uno tiene su secreto TOTP en la tabla (totp_secreto).
 */
export const correosAdmin = () => env('PORTAL_ADMIN_EMAIL', '').split(',').map(normalizarCorreo).filter(Boolean)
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
  esAdmin: f.es_admin === true || esCorreoAdmin(f.correo),
  adminFijo: esCorreoAdmin(f.correo),
  sesionesDesde: Date.parse(f.sesiones_desde) || 0,
})

// Sin la columna es_admin (falta correr supabase/005_administradores.sql) el portal sigue funcionando: solo con
// los administradores de PORTAL_ADMIN_EMAIL.
const sinColumna = (e: unknown, col: string) => (e as Error)?.message?.includes(col) && (e as Error).message.includes('does not exist')
let avisoColumna = false
const COLUMNAS = 'id,correo,nombre,nits,programacion,activo,creado,sesiones_desde'
async function leerFilas(): Promise<FilaUsuario[]> {
  try {
    return await rest<FilaUsuario[]>(`portal_usuarios?select=${COLUMNAS},es_admin&order=nombre`)
  } catch (e) {
    if (!sinColumna(e, 'es_admin')) throw e
    if (!avisoColumna) console.warn('usuarios: falta la columna es_admin (corra supabase/005_administradores.sql); solo PORTAL_ADMIN_EMAIL es administrador')
    avisoColumna = true
    return (await rest<FilaUsuario[]>(`portal_usuarios?select=${COLUMNAS}&order=nombre`)).map(f => ({ ...f, es_admin: false }))
  }
}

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
    filas = await leerFilas()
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

// El secreto TOTP no va en la lista guardada en memoria: se lee solo al verificar el código.
const SECRETO = /^[A-Z2-7]{32}$/

/** Secreto TOTP (base32) del administrador, o null si aún no tiene. */
export async function secretoTotpCuenta(id: string): Promise<string | null> {
  const f = await rest<{ totp_secreto: string | null }[]>(`portal_usuarios?select=totp_secreto&id=eq.${encodeURIComponent(id)}`)
    .catch(e => { if (sinColumna(e, 'totp_secreto')) return []; throw e })
  const s = f[0]?.totp_secreto ?? null
  return s && SECRETO.test(s) ? s : null
}

/** Ids de las cuentas que ya tienen secreto TOTP. */
export async function cuentasConCodigo(): Promise<Set<string>> {
  const f = await rest<{ id: string }[]>('portal_usuarios?select=id&totp_secreto=not.is.null')
    .catch(e => { if (sinColumna(e, 'totp_secreto')) return []; throw e })
  return new Set(f.map(x => x.id))
}
