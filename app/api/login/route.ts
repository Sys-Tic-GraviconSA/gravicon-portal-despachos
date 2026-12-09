import { NextResponse, type NextRequest } from 'next/server'
import { rechazarPeticion } from '@/lib/server/peticion'
import { buscarUsuario, correoAdmin, idPorCorreo, normalizarCorreo, olvidarCache } from '@/lib/server/usuarios'
import { registrar } from '@/lib/server/accesos'
import { aceptoVigente } from '@/lib/server/aceptaciones'
import { verificarClave } from '@/lib/server/supabaseAuth'
import { abrirSesion, ipAdminPermitida, ipCliente } from '@/lib/server/auth'
import { excedido, limpiar } from '@/lib/server/limite'
import { secretoTotpDe, verificarTotp } from '@/lib/server/totp'
import { enProduccion } from '@/lib/server/env'

const QUINCE_MIN = 15 * 60_000

export async function POST(req: NextRequest) {
  // Mismo origen, solo JSON y cuerpo pequeño (protección CSRF junto con SameSite=Strict)
  const rechazo = rechazarPeticion(req)
  if (rechazo) return rechazo
  const cuerpo = await req.json().catch(() => ({}))
  const correo = normalizarCorreo(cuerpo?.correo).slice(0, 254)
  const clave = String(cuerpo?.clave ?? '').slice(0, 200)
  const codigo = String(cuerpo?.codigo ?? '').replace(/\D/g, '').slice(0, 6)
  if (!correo || !clave) return NextResponse.json({ error: 'Escriba correo y contraseña' }, { status: 400 })

  const ip = await ipCliente()
  if ((await excedido(`ip:${ip}`, 20, QUINCE_MIN)) || (await excedido(`u:${correo}`, 8, QUINCE_MIN))) {
    await registrar('limite', await idPorCorreo(correo), 'inicio de sesión')
    return NextResponse.json({ error: 'Demasiados intentos. Espere 15 minutos e intente de nuevo.' }, { status: 429 })
  }

  let u
  try {
    const id = await verificarClave(correo, clave)
    u = id ? await buscarUsuario(id) : undefined
    if (id && !u) { // cuenta recién creada que aún no está en la lista guardada: se relee una vez
      olvidarCache()
      u = await buscarUsuario(id)
    }
  } catch (e) {
    console.error('login: no se pudo verificar en Supabase:', (e as Error).message)
    return NextResponse.json({ error: 'No pudimos conectarnos en este momento. Intente de nuevo en unos segundos.' }, { status: 503 })
  }
  if (!u) {
    // A quién iba el intento (si el correo es de una cuenta); de un correo desconocido no se guarda nada
    await registrar('fallido', await idPorCorreo(correo), 'contraseña incorrecta o cuenta inactiva')
    return NextResponse.json({ error: 'Correo o contraseña incorrectos' }, { status: 401 })
  }

  // Administrador: además de la contraseña, el código de su app de autenticación (PORTAL_ADMIN_TOTP_SECRET)
  if (u.esAdmin) {
    if (!ipAdminPermitida(ip)) {
      await registrar('fallido', u.id, `administrador desde una IP no permitida (PORTAL_ADMIN_IPS)`)
      return NextResponse.json({ error: 'Correo o contraseña incorrectos' }, { status: 401 })
    }
    const secreto = process.env.PORTAL_ADMIN_TOTP_SECRET?.trim()
    if (secreto) {
      if (!codigo) return NextResponse.json({ error: 'Escriba el código de 6 dígitos de su app de autenticación', pideCodigo: true }, { status: 401 })
      let valido = false
      try {
        valido = verificarTotp(secretoTotpDe(secreto, u.correo, u.correo === correoAdmin()), codigo)
      } catch (e) {
        console.error('login: PORTAL_ADMIN_TOTP_SECRET mal configurado:', (e as Error).message)
        return NextResponse.json({ error: 'No pudimos verificar el código. Intente más tarde.' }, { status: 503 })
      }
      if (!valido) await registrar('codigo_fallido', u.id, 'código de la app de autenticación incorrecto')
      if (!valido) return NextResponse.json({ error: 'El código no es válido. Espere el siguiente e intente de nuevo.', pideCodigo: true }, { status: 401 })
      // Sin reuso entre instancias de Vercel: un código ya aceptado no vale otra vez en los próximos 2 minutos
      if (await excedido(`totp-usado:${u.id}:${codigo}`, 1, 2 * 60_000)) {
        await registrar('codigo_fallido', u.id, 'código de la app de autenticación ya usado')
        return NextResponse.json({ error: 'Ese código ya se usó. Espere el siguiente e intente de nuevo.', pideCodigo: true }, { status: 401 })
      }
    } else if (enProduccion) {
      // En producción el administrador no entra sin segundo factor (falla cerrado)
      console.error('login: falta PORTAL_ADMIN_TOTP_SECRET; el administrador no puede entrar (npm run cliente -- totp)')
      return NextResponse.json({ error: 'Falta configurar el segundo factor del administrador (PORTAL_ADMIN_TOTP_SECRET).' }, { status: 503 })
    } else {
      console.error('login: el administrador entró sin segundo factor (solo en desarrollo); configure PORTAL_ADMIN_TOTP_SECRET')
    }
  }

  await limpiar(`u:${correo}`)
  await abrirSesion(u.id, u.esAdmin)
  await registrar('entrada', u.id)
  // Sin aceptar los términos vigentes va primero a /aceptar
  const acepto = await aceptoVigente(u.id).catch(() => false)
  return NextResponse.json({ nombre: u.nombre, destino: !acepto ? '/aceptar' : u.esAdmin && !u.nits.length ? '/configuracion' : '/graficas' })
}
