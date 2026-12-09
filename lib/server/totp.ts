import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

// Segundo factor del administrador: código TOTP de 6 dígitos (RFC 6238, SHA-1, 30 s), el que muestran
// Google Authenticator, Microsoft Authenticator, Authy, etc. Cada administrador tiene su secreto (base32) en
// portal_usuarios.totp_secreto; PORTAL_ADMIN_TOTP_SECRET (opcional) queda como respaldo para los que no tienen.

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const PASO_S = 30

function base32(texto: string): Buffer {
  const limpio = texto.toUpperCase().replace(/[\s=-]/g, '')
  let bits = 0, valor = 0
  const salida: number[] = []
  for (const ch of limpio) {
    const i = ALFABETO.indexOf(ch)
    if (i < 0) throw new Error('PORTAL_ADMIN_TOTP_SECRET no es base32 válido')
    valor = (valor << 5) | i
    bits += 5
    if (bits >= 8) {
      salida.push((valor >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(salida)
}

function codigoEn(secreto: Buffer, paso: number): string {
  const contador = Buffer.alloc(8)
  contador.writeBigUInt64BE(BigInt(paso))
  const h = createHmac('sha1', secreto).update(contador).digest()
  const o = h[h.length - 1] & 0x0f
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]
  return String(n % 1_000_000).padStart(6, '0')
}

// Último paso aceptado por secreto: un código ya usado no sirve otra vez (en esta instancia; el límite de intentos
// cubre el resto). Por secreto, para que el ingreso de un administrador no invalide el código de otro.
const ultimoPaso = new Map<string, number>()

/** true si `codigo` es el de ahora (±30 s de tolerancia de reloj) y no se usó antes. */
export function verificarTotp(secretoBase32: string, codigo: string, ahoraMs = Date.now()): boolean {
  if (!/^\d{6}$/.test(codigo)) return false
  const secreto = base32(secretoBase32)
  if (secreto.length < 10) throw new Error('PORTAL_ADMIN_TOTP_SECRET es muy corto (mínimo 16 caracteres base32)')
  const actual = Math.floor(ahoraMs / 1000 / PASO_S)
  const clave = createHmac('sha256', 'totp-usado').update(secreto).digest('hex')
  for (const paso of [actual - 1, actual, actual + 1]) {
    if (paso <= (ultimoPaso.get(clave) ?? -1)) continue
    if (timingSafeEqual(Buffer.from(codigoEn(secreto, paso)), Buffer.from(codigo))) {
      ultimoPaso.set(clave, paso)
      return true
    }
  }
  return false
}

function aBase32(b: Buffer): string {
  let bits = 0, valor = 0, s = ''
  for (const byte of b) {
    valor = (valor << 8) | byte
    bits += 8
    while (bits >= 5) {
      s += ALFABETO[(valor >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) s += ALFABETO[(valor << (5 - bits)) & 31]
  return s
}

/** Secreto nuevo (160 bits, base32) para registrar en la app de autenticación. */
export const nuevoSecretoTotp = () => aBase32(randomBytes(20))

/**
 * Secreto TOTP de un administrador: derivado del maestro (PORTAL_ADMIN_TOTP_SECRET) y de su correo. Cada uno tiene
 * códigos distintos con una sola variable de entorno, y el maestro no queda en el teléfono de nadie: quien tenga el
 * secreto de un administrador no puede sacar el de otro.
 */
export function secretoTotpDe(maestroBase32: string, correo: string): string {
  const maestro = base32(maestroBase32)
  if (maestro.length < 10) throw new Error('PORTAL_ADMIN_TOTP_SECRET es muy corto (mínimo 16 caracteres base32)')
  return aBase32(createHmac('sha256', maestro).update(`admin:${correo.trim().toLowerCase()}`).digest().subarray(0, 20))
}

/** Para pruebas: el código de un paso dado. */
export const _codigoTotp = (secretoBase32: string, ahoraMs: number) => codigoEn(base32(secretoBase32), Math.floor(ahoraMs / 1000 / PASO_S))

/** Enlace otpauth:// que lee la app de autenticación (en el QR o tocándolo en el celular). */
export const enlaceTotp = (correo: string, secreto: string) =>
  `otpauth://totp/${encodeURIComponent(`Portal despachos:${correo}`)}?secret=${secreto}&issuer=Gravicon&algorithm=SHA1&digits=6&period=30`
