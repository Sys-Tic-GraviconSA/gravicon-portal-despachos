import { randomInt } from 'node:crypto'
import { errorClave } from '../claves'

export { errorClave }

/**
 * Contraseña temporal fácil de dictar o copiar: tres grupos de 4 separados con guion (Kp7m-Xq4t-Rz9w).
 * Sin caracteres que se confunden (0/O, 1/l/I). Unos 70 bits de azar. El portal obliga a cambiarla al entrar.
 */
export function claveTemporal(): string {
  const letras = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', todo = letras + '23456789'
  for (;;) {
    const grupos = [0, 1, 2].map(() => Array.from({ length: 4 }, () => todo[randomInt(todo.length)]).join(''))
    const clave = grupos.join('-')
    if (!errorClave(clave)) return clave
  }
}
