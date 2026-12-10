// Requisitos de una contraseña nueva. Lo usan el servidor (que decide) y el formulario (que los muestra mientras se escribe).
// Las contraseñas las guarda Supabase Auth (cifradas con bcrypt).


// Contraseñas y palabras que aparecen primero en cualquier lista de ataque
const COMUNES = ['password', 'contrasena', 'contraseña', 'clave', 'qwerty', 'asdf', 'zxcv', 'admin', 'administrador', 'usuario',
  'gravicon', 'gravas', 'concretos', 'agregados', 'despacho', 'despachos', 'portal', 'colombia', 'villavicencio', 'bogota',
  'cuncia', 'acacias', 'usme', 'bienvenido', 'welcome', 'letmein', 'iloveyou', 'teamo', 'temporal']
const SECUENCIAS = ['0123456789', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm']

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Requisitos de una contraseña nueva; devuelve el error o '' si sirve. `correo`: no puede contener su nombre de usuario. */
export function errorClave(clave: string, correo = ''): string {
  if (clave.length < 12) return 'La contraseña debe tener al menos 12 caracteres'
  if (clave.length > 72) return 'La contraseña puede tener máximo 72 caracteres' // límite de bcrypt
  if (!/[a-zñ]/.test(clave) || !/[A-ZÑ]/.test(clave) || !/\d/.test(clave) || !/[^\p{L}\d]/u.test(clave)) {
    return 'La contraseña debe tener mayúsculas, minúsculas, números y al menos un símbolo (por ejemplo ! # $ % . -)'
  }
  const s = sinTildes(clave)
  if (/(.)\1\1\1/.test(s)) return 'La contraseña no puede repetir el mismo carácter 4 veces seguidas'
  if (new Set(s).size < 7 || /^(.{1,6})\1{2,}/.test(s)) return 'La contraseña es muy repetitiva: use más caracteres distintos'
  for (const q of SECUENCIAS) {
    for (let i = 0; i + 4 <= q.length; i++) {
      const trozo = q.slice(i, i + 4)
      if (s.includes(trozo) || s.includes([...trozo].reverse().join(''))) return 'La contraseña no puede tener secuencias como 1234, abcd o qwer'
    }
  }
  const letras = s.replace(/[^a-zñ]/g, '')
  if (COMUNES.some(p => letras.includes(sinTildes(p)))) return 'La contraseña es muy fácil de adivinar: no use palabras como «gravicon», «portal», «clave» o «admin»'
  const usuario = sinTildes(correo.split('@')[0] ?? '').split(/[^a-z0-9ñ]+/).filter(p => p.length >= 4)
  if (usuario.some(p => s.includes(p))) return 'La contraseña no puede contener su nombre de usuario'
  return ''
}

/** Requisitos básicos, para mostrarlos como lista con ✓ mientras la persona escribe. */
export function requisitosClave(clave: string): { texto: string; ok: boolean }[] {
  return [
    { texto: '12 caracteres o más', ok: clave.length >= 12 },
    { texto: 'Mayúscula y minúscula', ok: /[a-zñ]/.test(clave) && /[A-ZÑ]/.test(clave) },
    { texto: 'Un número', ok: /\d/.test(clave) },
    { texto: 'Un símbolo (! # $ % . -)', ok: /[^\p{L}\d]/u.test(clave) },
  ]
}
