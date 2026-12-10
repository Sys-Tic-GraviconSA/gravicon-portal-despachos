import { NextResponse, type NextRequest } from 'next/server'
import { rechazarPeticion } from '@/lib/server/peticion'
import { adminSesion } from '@/lib/server/auth'
import { cerrarSesionesDe, correoValido, normalizarCorreo, normalizarNit, olvidarCache, usuarios } from '@/lib/server/usuarios'
import { registrar } from '@/lib/server/accesos'
import { aceptacionesPorCuenta } from '@/lib/server/aceptaciones'
import { VERSION_POLITICAS } from '@/lib/politicas'
import { ErrorSupabase, bloquearCuentaAuth, borrarCuentaAuth, crearCuentaAuth, ponerClaveAuth, rest } from '@/lib/server/supabaseAuth'
import { claveTemporal } from '@/lib/server/claves'

// Administración de cuentas. Solo un administrador en sesión.
// Un administrador puede dar y quitar el rol a otras cuentas; a los fijos (PORTAL_ADMIN_EMAIL) no se les quita.

const sinPermiso = () => NextResponse.json({ error: 'Solo el administrador puede hacer esto' }, { status: 403 })
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const lista = (v: unknown, sep: RegExp) =>
  (Array.isArray(v) ? v.map(String) : String(v ?? '').split(sep)).map(x => x.trim()).filter(Boolean)
const nitsDe = (v: unknown) => [...new Set(lista(v, /[,;\s]+/).map(normalizarNit).filter(n => n.length >= 5 && n.length <= 15))]
// La contraseña temporal sale una sola vez, en esta respuesta: que ningún caché la guarde
const SIN_CACHE = { 'Cache-Control': 'no-store' }

const nombresDe = (v: unknown) => [...new Set(lista(v, /\|/).map(x => x.slice(0, 120)))].slice(0, 30)

export async function GET() {
  const yo = await adminSesion()
  if (!yo) return sinPermiso()
  olvidarCache()
  // Prueba de aceptación de términos y datos; si la tabla aún no existe, la lista de cuentas sale igual
  const aceptaciones = await aceptacionesPorCuenta().catch(e => { console.error('admin aceptaciones:', (e as Error).message); return null })
  const todos = [...(await usuarios()).values()].map(({ id, correo, nombre, nits, programacion, activo, creado, esAdmin, adminFijo }) => {
    const a = aceptaciones?.get(id)
    return { id, correo, nombre, nits, programacion, activo, creado, esAdmin, adminFijo,
      aceptacion: a ? { ...a, vigente: a.version === VERSION_POLITICAS } : null }
  })
  return NextResponse.json({ usuarios: todos, yo: yo.id })
}

/**
 * Crea una cuenta con una contraseña temporal, que se devuelve una sola vez para que el administrador se la entregue
 * al cliente. Al entrar por primera vez, el portal le obliga a cambiarla por una propia.
 * Con esAdmin: cuenta de administrador (el NIT es opcional).
 */
export async function POST(req: NextRequest) {
  const admin = await adminSesion()
  if (!admin) return sinPermiso()
  const rechazo = rechazarPeticion(req)
  if (rechazo) return rechazo
  const c = await req.json().catch(() => ({}))
  const correo = normalizarCorreo(c?.correo).slice(0, 254)
  const nombre = String(c?.nombre ?? '').trim().slice(0, 120)
  const nits = nitsDe(c?.nits)
  const programacion = nombresDe(c?.programacion)
  const esAdmin = c?.esAdmin === true
  if (!correoValido(correo)) return NextResponse.json({ error: 'Correo no válido' }, { status: 400 })
  if (!nombre) return NextResponse.json({ error: 'Escriba el nombre de la empresa' }, { status: 400 })
  if (!nits.length && !esAdmin) return NextResponse.json({ error: 'Escriba al menos un NIT (sin dígito de verificación)' }, { status: 400 })

  const clave = claveTemporal()
  let id: string
  try {
    id = await crearCuentaAuth(correo, clave)
  } catch (e) {
    if (e instanceof ErrorSupabase && (e.codigo === 'email_exists' || e.estado === 422)) {
      return NextResponse.json({ error: 'Ya existe una cuenta con ese correo' }, { status: 409 })
    }
    console.error('admin crear:', (e as Error).message)
    return NextResponse.json({ error: 'No se pudo crear la cuenta. Intente de nuevo.' }, { status: 502 })
  }
  try {
    await rest('portal_usuarios', {
      metodo: 'POST', prefer: 'return=minimal',
      cuerpo: { id, correo, nombre, nits, programacion, activo: true, creado_por: admin.correo,
        ...(esAdmin ? { es_admin: true } : {}) },
    })
  } catch (e) {
    await borrarCuentaAuth(id).catch(() => {}) // no dejar una cuenta de Auth sin perfil
    console.error('admin crear perfil:', (e as Error).message)
    return NextResponse.json({ error: 'No se pudo guardar la cuenta. Intente de nuevo.' }, { status: 502 })
  }
  olvidarCache()
  await registrar('admin', admin.id, esAdmin ? `creó la cuenta de administrador ${correo}` : `creó la cuenta ${correo} (NIT ${nits.join(', ')})`)
  return NextResponse.json({ ok: true, id, claveTemporal: clave }, { headers: SIN_CACHE })
}

/**
 * Cambia nombre, NIT, nombres de programación o si está activa, o cierra sus sesiones abiertas.
 * admin: true/false da o quita el rol de administrador y cierra las sesiones de la cuenta.
 * nuevaClave: true pone una contraseña temporal nueva (el cliente la pidió a soporte), cierra sus sesiones y la
 * devuelve una sola vez. Al entrar, el portal obliga a cambiarla.
 */
export async function PATCH(req: NextRequest) {
  const admin = await adminSesion()
  if (!admin) return sinPermiso()
  const rechazo = rechazarPeticion(req)
  if (rechazo) return rechazo
  const c = await req.json().catch(() => ({}))
  const id = String(c?.id ?? '')
  if (!UUID.test(id)) return NextResponse.json({ error: 'La cuenta no existe' }, { status: 404 })
  const actual = (await usuarios()).get(id)
  if (!actual) return NextResponse.json({ error: 'La cuenta no existe' }, { status: 404 })

  // Cerrar las sesiones abiertas de la cuenta en todos los equipos (p. ej. si cree que alguien más la usa)
  if (c.cerrarSesiones === true) {
    try {
      await cerrarSesionesDe(id)
    } catch (e) {
      console.error('admin cerrar sesiones:', (e as Error).message)
      return NextResponse.json({ error: 'No se pudieron cerrar las sesiones. Intente de nuevo.' }, { status: 502 })
    }
    await registrar('admin', admin.id, `cerró las sesiones de ${actual.correo}`)
    return NextResponse.json({ ok: true })
  }

  // Contraseña temporal nueva: la única forma de recuperar o cambiar una contraseña es pedirla a soporte
  if (c.nuevaClave === true) {
    if (!actual.activo) return NextResponse.json({ error: 'Active la cuenta antes de ponerle una contraseña' }, { status: 400 })
    if (actual.id === admin.id) return NextResponse.json({ error: 'Su propia contraseña la cambia otro administrador' }, { status: 400 })
    const clave = claveTemporal()
    try {
      await ponerClaveAuth(id, clave, true)
    } catch (e) {
      console.error('admin nueva clave:', (e as Error).message)
      return NextResponse.json({ error: 'No se pudo poner la contraseña. Intente de nuevo.' }, { status: 502 })
    }
    // La contraseña ya cambió: si esto falla, la sesión abierta vence sola (8 h) y la clave igual se entrega
    await cerrarSesionesDe(id).catch(e => console.error('admin nueva clave: no se cerraron las sesiones:', (e as Error).message))
    await registrar('admin', admin.id, `puso una contraseña temporal nueva a ${actual.correo}`)
    return NextResponse.json({ ok: true, claveTemporal: clave }, { headers: SIN_CACHE })
  }

  // Dar o quitar el rol de administrador
  if (c.admin === true || c.admin === false) {
    const dar = c.admin === true
    if (c.admin === false) {
      if (!actual.esAdmin) return NextResponse.json({ ok: true })
      if (actual.adminFijo) return NextResponse.json({ error: 'Es un administrador fijo (PORTAL_ADMIN_EMAIL): no se le puede quitar el rol desde el portal' }, { status: 400 })
      if (actual.id === admin.id) return NextResponse.json({ error: 'No puede quitarse el rol de administrador a sí mismo' }, { status: 400 })
    }
    if (c.admin === true && !actual.activo) return NextResponse.json({ error: 'Active la cuenta antes de hacerla administrador' }, { status: 400 })
    try {
      // Cierra sus sesiones: una sesión de cliente no se vuelve de administrador sin volver a entrar
      await rest(`portal_usuarios?id=eq.${encodeURIComponent(id)}`, {
        metodo: 'PATCH', prefer: 'return=minimal',
        cuerpo: { es_admin: dar, totp_secreto: null, sesiones_desde: new Date().toISOString() },
      })
    } catch (e) {
      console.error('admin rol:', (e as Error).message)
      return NextResponse.json({ error: 'No se pudo guardar el cambio. Intente de nuevo.' }, { status: 502 })
    }
    olvidarCache()
    await registrar('admin', admin.id, dar ? `dio el rol de administrador a ${actual.correo}` : `quitó el rol de administrador a ${actual.correo}`)
    return NextResponse.json({ ok: true })
  }

  const cambios: Record<string, unknown> = {}
  if (c.nombre !== undefined) {
    const nombre = String(c.nombre).trim().slice(0, 120)
    if (!nombre) return NextResponse.json({ error: 'El nombre no puede quedar vacío' }, { status: 400 })
    cambios.nombre = nombre
  }
  if (c.nits !== undefined) {
    const nits = nitsDe(c.nits)
    if (!nits.length && !actual.esAdmin) return NextResponse.json({ error: 'La cuenta necesita al menos un NIT' }, { status: 400 })
    cambios.nits = nits
  }
  if (c.programacion !== undefined) cambios.programacion = nombresDe(c.programacion)
  if (c.activo !== undefined) {
    if (actual.esAdmin) return NextResponse.json({ error: 'Una cuenta de administrador no se puede desactivar: primero quítele el rol de administrador' }, { status: 400 })
    cambios.activo = c.activo === true
  }
  if (!Object.keys(cambios).length) return NextResponse.json({ ok: true })

  try {
    if (cambios.activo !== undefined && cambios.activo !== actual.activo) {
      await bloquearCuentaAuth(id, cambios.activo === false)
      if (cambios.activo === false) cambios.sesiones_desde = new Date().toISOString() // la saca de inmediato
    }
    await rest(`portal_usuarios?id=eq.${encodeURIComponent(id)}`, { metodo: 'PATCH', prefer: 'return=minimal', cuerpo: cambios })
  } catch (e) {
    console.error('admin cambiar:', (e as Error).message)
    return NextResponse.json({ error: 'No se pudo guardar el cambio. Intente de nuevo.' }, { status: 502 })
  }
  olvidarCache()
  const que = Object.entries(cambios).filter(([k]) => k !== 'sesiones_desde').map(([k, v]) =>
    k === 'activo' ? (v ? 'activó' : 'desactivó') : k === 'nits' ? `NIT ${(v as string[]).join(', ')}` : k === 'nombre' ? `nombre «${v}»` : 'nombres de programación')
  await registrar('admin', admin.id, `${actual.correo}: ${que.join('; ')}`)
  return NextResponse.json({ ok: true })
}

/**
 * Borra una cuenta para siempre: la de Supabase Auth y su perfil (con su historial de accesos y su aceptación,
 * por la llave foránea con «on delete cascade»). Pide el correo de la cuenta como confirmación.
 * Queda constancia en el registro del administrador. La cuenta del administrador no se puede borrar.
 */
export async function DELETE(req: NextRequest) {
  const admin = await adminSesion()
  if (!admin) return sinPermiso()
  const rechazo = rechazarPeticion(req)
  if (rechazo) return rechazo
  const c = await req.json().catch(() => ({}))
  const id = String(c?.id ?? '')
  if (!UUID.test(id)) return NextResponse.json({ error: 'La cuenta no existe' }, { status: 404 })
  olvidarCache()
  const actual = (await usuarios()).get(id)
  if (!actual) return NextResponse.json({ error: 'La cuenta no existe' }, { status: 404 })
  if (actual.esAdmin) return NextResponse.json({ error: 'Una cuenta de administrador no se puede borrar: primero quítele el rol de administrador' }, { status: 400 })
  if (normalizarCorreo(c?.correo) !== actual.correo) return NextResponse.json({ error: 'El correo de confirmación no coincide' }, { status: 400 })

  try {
    await borrarCuentaAuth(id).catch(e => {
      if (e instanceof ErrorSupabase && e.estado === 404) return // ya no estaba en Auth: se borra solo el perfil
      throw e
    })
    await rest(`portal_usuarios?id=eq.${encodeURIComponent(id)}`, { metodo: 'DELETE', prefer: 'return=minimal' })
  } catch (e) {
    console.error('admin borrar:', (e as Error).message)
    return NextResponse.json({ error: 'No se pudo borrar la cuenta. Intente de nuevo.' }, { status: 502 })
  }
  olvidarCache()
  await registrar('admin', admin.id, `borró la cuenta ${actual.correo} (${actual.nombre}, NIT ${actual.nits.join(', ')})`)
  return NextResponse.json({ ok: true })
}
