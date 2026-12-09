import { NextResponse, type NextRequest } from 'next/server'
import { rechazarPeticion } from '@/lib/server/peticion'
import { correoValido, normalizarCorreo } from '@/lib/server/usuarios'
import { enviarCodigo } from '@/lib/server/supabaseAuth'
import { ipCliente } from '@/lib/server/auth'
import { excedido } from '@/lib/server/limite'
import { idPorCorreo } from '@/lib/server/usuarios'
import { registrar } from '@/lib/server/accesos'

const HORA = 60 * 60_000

/** Paso 1 del cambio de contraseña: envía un código de un solo uso al correo de la cuenta. */
export async function POST(req: NextRequest) {
  const rechazo = rechazarPeticion(req)
  if (rechazo) return rechazo
  const cuerpo = await req.json().catch(() => ({}))
  const correo = normalizarCorreo(cuerpo?.correo).slice(0, 254)
  if (!correoValido(correo)) return NextResponse.json({ error: 'Escriba un correo válido' }, { status: 400 })

  const ip = await ipCliente()
  if ((await excedido(`codigo-ip:${ip}`, 10, HORA)) || (await excedido(`codigo:${correo}`, 5, HORA))) {
    await registrar('limite', await idPorCorreo(correo), 'códigos por correo')
    return NextResponse.json({ error: 'Ya pidió varios códigos. Espere una hora e intente de nuevo.' }, { status: 429 })
  }
  try {
    await enviarCodigo(correo)
  } catch (e) {
    console.error('codigo: no se pudo enviar:', (e as Error).message)
    return NextResponse.json({ error: 'No pudimos enviar el código en este momento. Intente de nuevo en unos minutos.' }, { status: 503 })
  }
  // Misma respuesta exista o no la cuenta: no se revela qué correos están registrados
  return NextResponse.json({ ok: true })
}
