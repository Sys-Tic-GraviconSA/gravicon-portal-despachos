// Las contraseñas las guarda Supabase Auth (cifradas con bcrypt); aquí solo van los requisitos.

/** Requisitos de una contraseña nueva; devuelve el error o '' si sirve. */
export function errorClave(clave: string): string {
  if (clave.length < 10) return 'La contraseña debe tener al menos 10 caracteres'
  if (clave.length > 72) return 'La contraseña puede tener máximo 72 caracteres' // límite de bcrypt
  if (!/[a-zA-Z]/.test(clave) || !/\d/.test(clave)) return 'La contraseña debe tener letras y números'
  return ''
}
