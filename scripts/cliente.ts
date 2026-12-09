/**
 * Utilidades de consola del portal. Las cuentas de clientes se crean en /admin (solo el administrador).
 *
 *   npm run cliente -- buscar CEMEX          NIT y nombre de clientes en la pestaña Despachos
 *   npm run cliente -- nombres CONCREMOVIL   nombres de cliente en la programación (Zoho) que contienen el texto
 *   npm run cliente -- crear-admin           crea la cuenta del administrador (PORTAL_ADMIN_EMAIL), una sola vez
 *   npm run cliente -- totp                  secreto nuevo para el segundo factor del administrador (PORTAL_ADMIN_TOTP_SECRET)
 *
 * Después de crear-admin, el administrador pone su contraseña en /recuperar con el código del correo.
 */
import { sheets, libroDespachos, hojaDespachos } from '../lib/server/google'
import { correoAdmin, normalizarNit } from '../lib/server/usuarios'
import { ErrorSupabase, crearCuentaAuth, rest } from '../lib/server/supabaseAuth'
import { nombresProgramacion } from '../lib/server/programacion'
import { nuevoSecretoTotp } from '../lib/server/totp'

const [cmd, ...args] = process.argv.slice(2)

switch (cmd) {
  case 'totp': {
    // No toca ningún servicio: solo genera el secreto. Guárdelo en PORTAL_ADMIN_TOTP_SECRET (Vercel y .env.local)
    const secreto = nuevoSecretoTotp()
    const cuenta = encodeURIComponent(`Portal despachos:${correoAdmin()}`)
    console.log(`PORTAL_ADMIN_TOTP_SECRET=${secreto}`)
    console.log(`Agréguelo en la app de autenticación con este enlace (o escriba el secreto a mano):`)
    console.log(`otpauth://totp/${cuenta}?secret=${secreto}&issuer=Gravicon&algorithm=SHA1&digits=6&period=30`)
    break
  }
  case 'nombres': {
    const texto = args.join(' ').trim()
    if (!texto) throw new Error('uso: nombres TEXTO')
    const n = await nombresProgramacion(texto)
    for (const [nombre, k] of n) console.log(`${k}\tregistros\t${nombre}`)
    if (!n.length) console.log('Sin coincidencias')
    break
  }
  case 'buscar': {
    const texto = args.join(' ').trim().toUpperCase()
    if (!texto) throw new Error('uso: buscar TEXTO')
    const r = await sheets().spreadsheets.values.get({ spreadsheetId: libroDespachos(), range: `'${hojaDespachos()}'` })
    const [cab, ...resto] = (r.data.values ?? []) as string[][]
    const iNit = cab.indexOf('NIT cliente'), iCli = cab.indexOf('Cliente')
    const vistos = new Map<string, { nombre: string; n: number }>()
    for (const f of resto) {
      const nit = normalizarNit(f[iNit]), nombre = String(f[iCli] ?? '')
      if (!nit || !(nombre.toUpperCase().includes(texto) || nit.includes(texto))) continue
      const v = vistos.get(nit) ?? { nombre, n: 0 }
      v.n++
      vistos.set(nit, v)
    }
    for (const [nit, v] of vistos) console.log(`${nit}\t${v.n} líneas\t${v.nombre}`)
    if (!vistos.size) console.log('Sin coincidencias')
    break
  }
  case 'crear-admin': {
    const correo = correoAdmin()
    let id: string
    try {
      id = await crearCuentaAuth(correo)
    } catch (e) {
      if (e instanceof ErrorSupabase && (e.codigo === 'email_exists' || e.estado === 422)) {
        throw new Error(`Ya existe ${correo} en Supabase Auth. Si falta su fila en portal_usuarios, créela desde el SQL Editor.`)
      }
      throw e
    }
    await rest('portal_usuarios', {
      metodo: 'POST', prefer: 'return=minimal',
      cuerpo: { id, correo, nombre: 'Gravicon', nits: [], programacion: [], activo: true, creado_por: 'crear-admin' },
    })
    console.log(`Administrador creado: ${correo}\nAbra /recuperar, escriba ese correo y cree la contraseña con el código que le llega.`)
    break
  }
  default:
    console.log('comandos: buscar, nombres, crear-admin (ver scripts/cliente.ts)')
}
