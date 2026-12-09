import 'server-only'
import { env } from './env'

/**
 * Supabase Auth del portal (proyecto AUTH_SUPABASE_URL, distinto del de la programación).
 * Todo pasa por el servidor: el navegador nunca ve llaves ni tokens de Supabase.
 *   - anon (AUTH_SUPABASE_ANON_KEY): iniciar sesión, pedir y verificar el código OTP, cambiar la contraseña.
 *   - servicio (AUTH_SUPABASE_SERVICE_ROLE_KEY): crear y bloquear cuentas, y leer/escribir portal_usuarios.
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

/** Envía al correo un código de un solo uso. No crea cuentas: un correo desconocido no recibe nada. */
export async function enviarCodigo(correo: string): Promise<void> {
  try {
    await pedir('/auth/v1/otp', { metodo: 'POST', llave: anon(), cuerpo: { email: correo, create_user: false } })
  } catch (e) {
    // Correo sin cuenta: Supabase responde 4xx. No se le dice al navegador (no revelar qué correos existen).
    if (e instanceof ErrorSupabase && e.estado >= 400 && e.estado < 500 && e.estado !== 429) return
    throw e
  }
}

/** Verifica el código y cambia la contraseña. Devuelve el id del usuario, o null si el código no sirve. */
export async function cambiarClaveConCodigo(correo: string, codigo: string, clave: string): Promise<string | null> {
  let sesion: { access_token?: string; user?: { id?: string } }
  try {
    sesion = await pedir('/auth/v1/verify', { metodo: 'POST', llave: anon(), cuerpo: { type: 'email', email: correo, token: codigo } })
  } catch (e) {
    if (e instanceof ErrorSupabase && e.estado >= 400 && e.estado < 500 && e.estado !== 429) return null
    throw e
  }
  if (!sesion.access_token || !sesion.user?.id) return null
  await pedir('/auth/v1/user', { metodo: 'PUT', llave: anon(), token: sesion.access_token, cuerpo: { password: clave } })
  // La contraseña ya es del usuario: deja de ser temporal
  await pedir(`/auth/v1/admin/users/${encodeURIComponent(sesion.user.id)}`, {
    metodo: 'PUT', llave: servicio(), cuerpo: { app_metadata: { cambiar_clave: false } },
  }).catch(e => console.error('cambiar clave: no se quitó la marca de temporal:', (e as Error).message))
  // Cierra esa sesión de Supabase: el portal usa su propia cookie, no el token de Supabase
  await pedir('/auth/v1/logout', { metodo: 'POST', llave: anon(), token: sesion.access_token }).catch(() => {})
  return sesion.user.id
}

// --- Administración (llave de servicio) ---

/** Crea la cuenta en Supabase Auth, con el correo confirmado y sin contraseña (la pone el cliente con el código). */
export async function crearCuentaAuth(correo: string): Promise<string> {
  const r = await pedir<{ id: string }>('/auth/v1/admin/users', {
    metodo: 'POST', llave: servicio(), cuerpo: { email: correo, email_confirm: true },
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
