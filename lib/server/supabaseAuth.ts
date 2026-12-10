import 'server-only'
import { env } from './env'

/**
 * Supabase Auth del portal (proyecto AUTH_SUPABASE_URL, distinto del de la programación).
 * Todo pasa por el servidor: el navegador nunca ve llaves ni tokens de Supabase.
 *   - anon (AUTH_SUPABASE_ANON_KEY): iniciar sesión.
 *   - servicio (AUTH_SUPABASE_SERVICE_ROLE_KEY): crear y bloquear cuentas, poner contraseñas y leer/escribir portal_usuarios.
 */
const base = () => env('AUTH_SUPABASE_URL').replace(/\/+$/, '')
const anon = () => env('AUTH_SUPABASE_ANON_KEY')
const servicio = () => env('AUTH_SUPABASE_SERVICE_ROLE_KEY')

export class ErrorSupabase extends Error {
  constructor(public estado: number, public codigo: string, mensaje: string) {
    super(mensaje)
  }
}

async function pedir<T>(ruta: string, opc: { metodo?: string; llave: string; token?: string; cuerpo?: unknown; prefer?: string }): Promise<T> {
  const r = await fetch(base() + ruta, {
    method: opc.metodo ?? 'GET',
    headers: {
      apikey: opc.llave,
      // Llaves nuevas (sb_publishable_/sb_secret_) no son JWT: van solo en apikey. Las viejas (JWT) también en Bearer.
      ...(opc.token || !opc.llave.startsWith('sb_') ? { Authorization: `Bearer ${opc.token ?? opc.llave}` } : {}),
      'Content-Type': 'application/json',
      ...(opc.prefer ? { Prefer: opc.prefer } : {}),
    },
    body: opc.cuerpo === undefined ? undefined : JSON.stringify(opc.cuerpo),
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  })
  const texto = await r.text()
  const json = texto ? (() => { try { return JSON.parse(texto) } catch { return {} } })() : {}
  if (!r.ok) {
    const codigo = String(json.error_code ?? json.code ?? json.error ?? r.status)
    const msg = String(json.msg ?? json.message ?? json.error_description ?? json.error ?? `Supabase respondió ${r.status}`)
    throw new ErrorSupabase(r.status, codigo, msg)
  }
  return json as T
}

// --- Sesión y contraseña (llave anon) ---

/**
 * Id del usuario si el correo y la contraseña son correctos; null si no.
 * `cambiarClave`: la contraseña es temporal (la puso un administrador) y hay que cambiarla antes de entrar.
 * Va en app_metadata, que solo la llave de servicio puede escribir.
 */
export async function verificarClave(correo: string, clave: string): Promise<{ id: string; cambiarClave: boolean } | null> {
  try {
    const r = await pedir<{ access_token?: string; user?: { id?: string; app_metadata?: { cambiar_clave?: boolean } } }>('/auth/v1/token?grant_type=password', {
      metodo: 'POST', llave: anon(), cuerpo: { email: correo, password: clave },
    })
    // El portal usa su propia cookie: la sesión de Supabase se cierra enseguida
    if (r.access_token) await pedir('/auth/v1/logout', { metodo: 'POST', llave: anon(), token: r.access_token }).catch(() => {})
    return r.user?.id ? { id: r.user.id, cambiarClave: r.user.app_metadata?.cambiar_clave === true } : null
  } catch (e) {
    if (e instanceof ErrorSupabase && e.estado >= 400 && e.estado < 500) return null
    throw e
  }
}

// --- Administración (llave de servicio) ---

/**
 * Crea la cuenta en Supabase Auth con el correo confirmado. `claveTemporal`: contraseña que el portal obliga a
 * cambiar en el primer ingreso; sin ella la cuenta queda sin contraseña hasta que un administrador le ponga una.
 */
export async function crearCuentaAuth(correo: string, claveTemporal?: string): Promise<string> {
  const r = await pedir<{ id: string }>('/auth/v1/admin/users', {
    metodo: 'POST', llave: servicio(),
    cuerpo: { email: correo, email_confirm: true, ...(claveTemporal ? { password: claveTemporal, app_metadata: { cambiar_clave: true } } : {}) },
  })
  return r.id
}

/** Pone una contraseña. `temporal`: obliga a cambiarla en el próximo ingreso. */
export async function ponerClaveAuth(id: string, clave: string, temporal: boolean): Promise<void> {
  await pedir(`/auth/v1/admin/users/${encodeURIComponent(id)}`, {
    metodo: 'PUT', llave: servicio(), cuerpo: { password: clave, app_metadata: { cambiar_clave: temporal } },
  })
}

/** Bloquea o desbloquea el inicio de sesión en Supabase Auth. */
export async function bloquearCuentaAuth(id: string, bloquear: boolean): Promise<void> {
  await pedir(`/auth/v1/admin/users/${encodeURIComponent(id)}`, {
    metodo: 'PUT', llave: servicio(), cuerpo: { ban_duration: bloquear ? '876000h' : 'none' },
  })
}

export async function borrarCuentaAuth(id: string): Promise<void> {
  await pedir(`/auth/v1/admin/users/${encodeURIComponent(id)}`, { metodo: 'DELETE', llave: servicio() })
}

/** PostgREST del proyecto del portal con la llave de servicio. */
export function rest<T>(ruta: string, opc: { metodo?: string; cuerpo?: unknown; prefer?: string } = {}): Promise<T> {
  return pedir<T>('/rest/v1/' + ruta, { ...opc, llave: servicio() })
}
