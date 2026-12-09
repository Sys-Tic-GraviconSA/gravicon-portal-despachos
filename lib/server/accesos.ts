import 'server-only'
import { after } from 'next/server'
import { headers } from 'next/headers'
import { rest } from './supabaseAuth'

// Registro de accesos (tabla portal_accesos, supabase/003_accesos.sql): quién entra, desde qué IP y cuándo,
// los intentos fallidos y lo que hace el administrador. Lo ve solo el administrador en Configuración.
// Registrar nunca frena ni tumba la petición: si Supabase falla, se anota en el log y se sigue.

export type Evento = 'entrada' | 'fallido' | 'codigo_fallido' | 'salida' | 'uso' | 'limite' | 'clave_cambiada' | 'admin'

export interface Origen {
  ip: string
  pais: string | null
  ciudad: string | null
  navegador: string | null
}

const recortar = (v: string | null | undefined, max: number) => {
  // Sin caracteres de control (el registro no debe poder romper un log ni una tabla)
  const t = (v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim()
  return t ? t.slice(0, max) : null
}

/** IP, país, ciudad y navegador de la petición actual. En Vercel la IP y la ubicación las pone Vercel. */
export async function origenPeticion(): Promise<Origen> {
  const h = await headers()
  // Vercel reemplaza x-real-ip y x-forwarded-for con la IP real del cliente (no se pueden falsificar desde afuera)
  const ip = recortar(h.get('x-real-ip') || h.get('x-forwarded-for')?.split(',')[0], 64) ?? 'local'
  let ciudad = h.get('x-vercel-ip-city')
  try { ciudad = ciudad ? decodeURIComponent(ciudad) : null } catch { ciudad = null }
  return {
    ip: /^[0-9a-fA-F:.]+$/.test(ip) ? ip : 'no-válida',
    pais: recortar(h.get('x-vercel-ip-country'), 8),
    ciudad: recortar(ciudad, 80),
    navegador: recortar(h.get('user-agent'), 300),
  }
}

/** Anota un evento. No espera a Supabase: se escribe después de responder (after). */
export async function registrar(evento: Evento, usuario: string | null, detalle?: string) {
  const o = await origenPeticion()
  const fila = { evento, usuario, ip: o.ip, pais: o.pais, ciudad: o.ciudad, navegador: o.navegador, detalle: recortar(detalle, 300) }
  after(() => rest('portal_accesos', { metodo: 'POST', prefer: 'return=minimal', cuerpo: fila })
    .catch(e => console.error('accesos: no se pudo registrar', evento, (e as Error).message)))
}

// «Uso»: una marca cada 10 minutos por cuenta mientras navega, para saber hace cuánto la usó (sin una fila por clic)
const ultimoUso = new Map<string, number>()
const CADA_MS = 10 * 60_000
export async function registrarUso(usuario: string) {
  const ahora = Date.now()
  if ((ultimoUso.get(usuario) ?? 0) > ahora - CADA_MS) return
  ultimoUso.set(usuario, ahora)
  if (ultimoUso.size > 5_000) for (const [k, t] of ultimoUso) if (t < ahora - CADA_MS) ultimoUso.delete(k)
  await registrar('uso', usuario)
}
