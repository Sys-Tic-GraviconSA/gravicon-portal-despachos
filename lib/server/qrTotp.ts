import 'server-only'
import QRCode from 'qrcode'
import { enlaceTotp, nuevoSecretoTotp } from './totp'

export interface CodigoNuevo {
  correo: string
  secreto: string // para escribirlo a mano en la app
  enlace: string // otpauth://
  qr: string // data:image/png;base64 (la CSP admite img-src data:)
}

/** Secreto TOTP nuevo y su QR, para mostrarlo una sola vez al administrador que lo generó. */
export async function codigoNuevo(correo: string): Promise<CodigoNuevo> {
  const secreto = nuevoSecretoTotp()
  const enlace = enlaceTotp(correo, secreto)
  return { correo, secreto, enlace, qr: await QRCode.toDataURL(enlace, { margin: 1, width: 220, errorCorrectionLevel: 'M' }) }
}
