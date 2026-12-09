/**
 * Utilidades de consola del portal. Las cuentas de clientes se crean en /admin (solo el administrador).
 *
 *   npm run cliente -- buscar CEMEX          NIT y nombre de clientes en la pestaña Despachos
 *   npm run cliente -- nombres CONCREMOVIL   nombres de cliente en la programación (Zoho) que contienen el texto
 *   npm run cliente -- crear-admin           crea las cuentas de administrador de PORTAL_ADMIN_EMAIL que falten
 *   npm run cliente -- totp                  secreto maestro nuevo del segundo factor (PORTAL_ADMIN_TOTP_SECRET)
 *   npm run cliente -- totp CORREO           enlace de la app de autenticación de ese administrador (con el secreto ya puesto)
 *   npm run cliente -- clave-temporal CORREO...  contraseña temporal (se cambia al entrar); se guarda en un archivo privado, no en pantalla
 *
 * Después de crear-admin, cada administrador pone su contraseña en /recuperar con el código del correo.
 */
import { sheets, libroDespachos, hojaDespachos } from '../lib/server/google'
import { correoAdmin, correosAdmin, normalizarCorreo, normalizarNit } from '../lib/server/usuarios'
import { ErrorSupabase, crearCuentaAuth, ponerClaveAuth, rest } from '../lib/server/supabaseAuth'
import { claveTemporal } from '../lib/server/claves'
import { appendFileSync, chmodSync, existsSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { nombresProgramacion } from '../lib/server/programacion'
import { nuevoSecretoTotp, secretoTotpDe } from '../lib/server/totp'

const [cmd, ...args] = process.argv.slice(2)

switch (cmd) {
  case 'totp': {
    // No toca ningún servicio. Sin correo: secreto maestro nuevo (guárdelo en PORTAL_ADMIN_TOTP_SECRET, Vercel y .env.local).
    // Con correo de un administrador: su secreto, derivado del maestro que ya está en .env.local.
    const correo = args[0] ? normalizarCorreo(args[0]) : correoAdmin()
    if (!correosAdmin().includes(correo)) throw new Error(`${correo} no está en PORTAL_ADMIN_EMAIL`)
    const maestro = args[0] ? process.env.PORTAL_ADMIN_TOTP_SECRET?.trim() : nuevoSecretoTotp()
    if (!maestro) throw new Error('Falta PORTAL_ADMIN_TOTP_SECRET en .env.local (genérelo con: npm run cliente -- totp)')
    const secreto = secretoTotpDe(maestro, correo)
    const cuenta = encodeURIComponent(`Portal despachos:${correo}`)
    if (!args[0]) console.log(`PORTAL_ADMIN_TOTP_SECRET=${maestro}  (secreto maestro: va solo en Vercel y .env.local, no en un teléfono)`)
    console.log(`Para ${correo}: agréguelo en la app de autenticación con este enlace (o escriba el secreto ${secreto} a mano):`)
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
    // Crea solo las que faltan; una cuenta que ya existe en portal_usuarios no se toca
    const existentes = new Set((await rest<{ correo: string }[]>('portal_usuarios?select=correo')).map(f => normalizarCorreo(f.correo)))
    for (const correo of correosAdmin()) {
      if (existentes.has(correo)) { console.log(`Ya existe: ${correo}`); continue }
      let id: string
      try {
        id = await crearCuentaAuth(correo)
      } catch (e) {
        if (e instanceof ErrorSupabase && (e.codigo === 'email_exists' || e.estado === 422)) {
          console.error(`Ya existe ${correo} en Supabase Auth pero no en portal_usuarios: créela desde el SQL Editor.`)
          continue
        }
        throw e
      }
      await rest('portal_usuarios', {
        metodo: 'POST', prefer: 'return=minimal',
        cuerpo: { id, correo, nombre: correo.split('@')[0], nits: [], programacion: [], activo: true, creado_por: 'crear-admin' },
      })
      console.log(`Administrador creado: ${correo}`)
    }
    console.log('Cada uno abre /recuperar, escribe su correo y crea la contraseña con el código que le llega.')
    break
  }
  case 'clave-temporal': {
    // La contraseña no sale en pantalla ni en el historial: va a un archivo que solo lee este usuario del equipo.
    // Entréguela por un canal privado y borre el archivo. Al entrar, el portal obliga a cambiarla.
    if (!args.length) throw new Error('uso: clave-temporal CORREO [CORREO...]')
    const filas = await rest<{ id: string; correo: string }[]>('portal_usuarios?select=id,correo')
    const archivo = join(homedir(), 'claves-temporales-portal.txt')
    if (!existsSync(archivo)) writeFileSync(archivo, '', { mode: 0o600 })
    chmodSync(archivo, 0o600)
    for (const correo of args.map(normalizarCorreo)) {
      const f = filas.find(x => normalizarCorreo(x.correo) === correo)
      if (!f) { console.error(`No existe la cuenta ${correo}`); continue }
      const clave = claveTemporal()
      await ponerClaveAuth(f.id, clave, true)
      appendFileSync(archivo, `${new Date().toISOString()}\t${correo}\t${clave}\n`)
      console.log(`Contraseña temporal puesta: ${correo}`)
    }
    console.log(`Quedaron en ${archivo} (solo su usuario puede leerlo). Entréguelas en privado y borre el archivo.`)
    break
  }
  default:
    console.log('comandos: buscar, nombres, crear-admin (ver scripts/cliente.ts)')
}
