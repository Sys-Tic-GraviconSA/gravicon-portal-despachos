import 'server-only'
import { createHash } from 'node:crypto'
import { rest } from './supabaseAuth'

// Límite de intentos (login, códigos, cambio de contraseña). Vive en Supabase (función portal_intento) para
// que valga entre todas las instancias de Vercel. La clave se guarda cifrada (sha256): nunca el correo ni la IP.
// Si Supabase no responde, se usa un límite en memoria de esta instancia (nunca se deja pasar sin límite).

const cifrar = (clave: string) => createHash('sha256').update('pcd:' + clave).digest('base64url')

const memoria = new Map<string, number[]>()
function excedidoEnMemoria(clave: string, max: number, ventanaMs: number): boolean {
  const ahora = Date.now()
  const lista = (memoria.get(clave) ?? []).filter(t => t > ahora - ventanaMs)
  lista.push(ahora)
  memoria.set(clave, lista)
  if (memoria.size > 10_000) {
    for (const [k, v] of memoria) if (!v.some(t => t > ahora - ventanaMs)) memoria.delete(k)
  }
  return lista.length > max
}

/** true si `clave` ya pasó de `max` intentos en `ventanaMs`. Registra el intento. */
export async function excedido(clave: string, max: number, ventanaMs: number): Promise<boolean> {
  const c = cifrar(clave)
  try {
    return await rest<boolean>('rpc/portal_intento', {
      metodo: 'POST', cuerpo: { p_clave: c, p_max: max, p_ventana_seg: Math.ceil(ventanaMs / 1000) },
    })
  } catch (e) {
    console.error('limite: Supabase no respondió, uso el límite en memoria:', (e as Error).message)
    return excedidoEnMemoria(c, max, ventanaMs)
  }
}

export async function limpiar(clave: string): Promise<void> {
  const c = cifrar(clave)
  memoria.delete(c)
  await rest('rpc/portal_limpiar_intentos', { metodo: 'POST', cuerpo: { p_clave: c } }).catch(() => {})
}
