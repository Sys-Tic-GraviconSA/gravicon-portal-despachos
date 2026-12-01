import { google, type sheets_v4 } from 'googleapis'
import { env } from './env'

// Cuenta de servicio de Google: GOOGLE_SA_JSON con el contenido del JSON (tal cual, entre comillas o en base64).
// Los errores dicen qué revisar, sin mostrar la llave.
function credenciales(): { client_email: string; private_key: string } {
  let json = process.env.GOOGLE_SA_JSON?.trim() ?? ''
  if (!json) throw new Error('Falta GOOGLE_SA_JSON (contenido del JSON de la cuenta de servicio de Google)')
  if (/^['"]/.test(json) && json.endsWith(json[0])) json = json.slice(1, -1)
  if (!json.startsWith('{')) json = Buffer.from(json, 'base64').toString('utf8')
  let sa: { client_email?: string; private_key?: string }
  try {
    sa = JSON.parse(json)
  } catch {
    throw new Error('GOOGLE_SA_JSON no es un JSON válido: pegue el contenido completo del archivo de la cuenta de servicio')
  }
  if (!sa.client_email || !sa.private_key) throw new Error('GOOGLE_SA_JSON no tiene client_email o private_key')
  return { client_email: sa.client_email, private_key: String(sa.private_key).replace(/\\n/g, '\n') }
}

const clientes = new Map<boolean, sheets_v4.Sheets>()

/** Cliente de Sheets. La API web solo lee; escribir lo usan los scripts de administración. */
export function sheets(escribir = false): sheets_v4.Sheets {
  let s = clientes.get(escribir)
  if (!s) {
    const c = credenciales()
    const auth = new google.auth.JWT({
      email: c.client_email,
      key: c.private_key,
      scopes: [escribir ? 'https://www.googleapis.com/auth/spreadsheets' : 'https://www.googleapis.com/auth/spreadsheets.readonly'],
    })
    s = google.sheets({ version: 'v4', auth })
    clientes.set(escribir, s)
  }
  return s
}

export const libroDespachos = () => env('SPREADSHEET_DESPACHOS_AGREGADOS')
export const hojaDespachos = () => env('HOJA_DESPACHOS_AGREGADOS', 'Despachos')

/**
 * Reintenta una llamada a Google cuando falla la red (tiempo agotado, conexión cortada) o Google
 * responde 429/5xx. Tres intentos con espera de 1 s y 2 s. Los demás errores (permisos, hoja
 * inexistente) salen de una vez.
 */
export async function conReintentos<T>(fn: () => Promise<T>, intentos = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn()
    } catch (e) {
      const err = e as { code?: string | number; status?: number; response?: { status?: number } }
      const estado = Number(err.response?.status ?? err.status ?? err.code)
      const deRed = typeof err.code === 'string' && /^(ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|ENOTFOUND|ENETUNREACH|EHOSTUNREACH|UND_ERR)/.test(err.code)
      const reintentable = deRed || estado === 429 || estado >= 500
      if (!reintentable || i >= intentos) throw e
      await new Promise(r => setTimeout(r, 1000 * i))
    }
  }
}
