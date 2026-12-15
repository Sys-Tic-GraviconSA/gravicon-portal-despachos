import { env } from './env'
import { INICIO_DATOS, claveMaterial } from '../cliente/datos'
import type { FiltrosClientes } from './despachos'

/**
 * Programación de agregados: la registra Gravicon en Zoho Creator y se sincroniza a la tabla
 * `registros_zoho_creator_programacion_agregados` del Supabase de Gravicon-Vision.
 *
 * En Zoho el nombre del cliente se escribe a mano (con variaciones: «Concremóvil S.A.S», «Concremivl S.A.S»…).
 * El bot `novasoft-api clientes-programacion` (novasoft_reportes) relaciona cada nombre con el cliente de
 * Novasoft y deja su NIT en `nit_cliente_bot`. Una cuenta ve las filas cuyo `nit_cliente_bot` está entre
 * sus NIT. Como respaldo (filas que el bot aún no relacionó, o marcó «SIN RELACIONAR»), también ve las
 * filas con los nombres exactos de su columna «programacion» en la pestaña Usuarios; esos se comparan
 * sin tildes, mayúsculas ni espacios de más.
 *
 * Al navegador solo llegan fecha, material, unidad, cantidad, planta, transporte y estado.
 * Nunca el nombre del cliente ni quién hizo el registro.
 */
export interface Programado {
  fecha: string      // AAAA-MM-DD (fecha de servicio)
  material: string   // como lo escriben en Zoho: «Grava ½»
  clave: string      // material normalizado para cruzar con los despachos: «GRAVA 1/2»
  unidad: string     // 't' o 'm³'
  cantidad: number
  planta: string     // 'Cuncía' | 'Acacías' | 'Usme'
  transporte: string // 'Gravicon/Incondor' o el del cliente
  estado: string     // 'Despachado' o ''
}

interface Fila {
  fecha_de_servicio: string | null
  nombre_del_cliente_o_empresa: string | null
  tipo_de_material: string | null
  unidad_de_medida: string | null
  cantidad: number | string | null
  planta: string | null
  responsable_del_transporte: string | null
  estado_del_despacho: string | null
  nit_cliente_bot?: string | null        // los llena el bot de novasoft_reportes (clientes-programacion)
  nombre_del_cliente_bot?: string | null
}

/** Nombre sin tildes, en mayúsculas y con un solo espacio: para comparar nombres de cliente */
const normalizarNombre = (s: unknown) =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim()

const PLANTA: Record<string, string> = { 'PLANTA CUNCIA': 'Cuncía', 'PLANTA ACACIAS': 'Acacías', 'PLANTA USME': 'Usme' }
const nombrePlanta = (p: unknown) => PLANTA[normalizarNombre(p)] ?? String(p ?? '').replace(/^Planta\s+/i, '')
const unidad = (u: unknown) => (/metro|m3|m³/i.test(String(u ?? '')) ? 'm³' : 't')

let cache: { exp: number; filas: Fila[] } | null = null
let enCurso: Promise<Fila[]> | null = null
const TTL_MS = 60_000 // la programación cambia durante el día: se relee como mucho cada minuto

async function leer(): Promise<Fila[]> {
  const url = new URL('/rest/v1/registros_zoho_creator_programacion_agregados', env('SUPABASE_PROGRAMACION_AGREGADOS_URL'))
  // '*' y no una lista: así funciona antes y después de crear la columna nit_cliente_bot
  url.searchParams.set('select', '*')
  url.searchParams.set('order', 'fecha_de_servicio.desc')
  url.searchParams.set('limit', '100000')
  const key = env('SUPABASE_PROGRAMACION_AGREGADOS_SERVICE_ROLE_KEY')
  const r = await fetch(url, { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: 'no-store', signal: AbortSignal.timeout(15_000) })
  if (!r.ok) throw new Error(`Supabase respondió ${r.status}`)
  return (await r.json()) as Fila[]
}

async function filas(): Promise<Fila[]> {
  if (cache && cache.exp > Date.now()) return cache.filas
  enCurso ??= leer().then(f => { cache = { exp: Date.now() + TTL_MS, filas: f }; return f }).catch(e => {
    if (cache) {
      console.error('programacion: no se pudo releer, uso los datos anteriores:', (e as Error).message)
      cache.exp = Date.now() + 15_000
      return cache.filas
    }
    throw e
  }).finally(() => { enCurso = null })
  return enCurso
}

/** Quién pide: una cuenta de cliente (solo lo suyo) o el administrador (todo). */
interface Alcance { nits: string[]; nombres: string[]; todo: boolean }

/** Filtro de filas de una cuenta: por NIT (relacionado por el bot) o por nombre asignado a mano. El administrador ve todo. */
function deLaCuenta({ nits, nombres, todo }: Alcance) {
  if (todo) return () => true
  const nitsCuenta = new Set(nits.map(n => String(n).replace(/\D/g, '')).filter(Boolean))
  const permitidos = new Set(nombres.map(normalizarNombre).filter(Boolean))
  return (f: Fila) => {
    const nitFila = String(f.nit_cliente_bot ?? '').replace(/\D/g, '')
    // Si el bot ya relacionó la fila con un NIT, manda el NIT: un nombre parecido no abre filas de otro cliente.
    // El respaldo por nombre solo aplica a filas sin NIT (aún sin relacionar o «SIN RELACIONAR»).
    if (nitFila) return nitsCuenta.has(nitFila)
    return permitidos.has(normalizarNombre(f.nombre_del_cliente_o_empresa))
  }
}

/** ¿La cuenta tiene alguna fila de programación, en cualquier fecha? (para mostrar o no la pestaña) */
export async function tieneProgramacion(a: Alcance): Promise<boolean> {
  return (await filas()).some(deLaCuenta(a))
}

/** Programación de una cuenta (por sus NIT y nombres asignados), con filtro opcional de fechas */
export async function programacionDe(a: Alcance, desde?: string, hasta?: string): Promise<Programado[]> {
  const es = deLaCuenta(a)
  return (await filas())
    .filter(es)
    .map(f => {
      const material = String(f.tipo_de_material ?? '').trim()
      return {
        fecha: String(f.fecha_de_servicio ?? '').slice(0, 10),
        material,
        clave: claveMaterial(material),
        unidad: unidad(f.unidad_de_medida),
        cantidad: Number(f.cantidad) || 0,
        planta: nombrePlanta(f.planta),
        transporte: String(f.responsable_del_transporte ?? '').trim(),
        estado: String(f.estado_del_despacho ?? '').trim(),
      }
    })
    // Solo desde el inicio de los datos del portal (antes no hay despachos con qué comparar)
    .filter(p => p.fecha >= INICIO_DATOS && (!desde || p.fecha >= desde) && (!hasta || p.fecha <= hasta))
}

/**
 * NIT y nombre de los clientes relacionados por el bot que tienen programación con esos filtros (lista del
 * administrador). Si el periodo llega hasta hoy, también cuentan los próximos servicios, que el portal muestra.
 */
export async function clientesProgramacion(q: FiltrosClientes): Promise<{ nit: string; nombre: string }[]> {
  const m = new Map<string, string>()
  const desde = q.desde > INICIO_DATOS ? q.desde : INICIO_DATOS
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
  const claves = new Set(q.materiales.map(claveMaterial))
  for (const f of await filas()) {
    const fecha = String(f.fecha_de_servicio ?? '').slice(0, 10)
    if (fecha < desde || (q.hasta && q.hasta < hoy && fecha > q.hasta)) continue
    if (q.plantas.length && !q.plantas.includes(nombrePlanta(f.planta))) continue
    if (claves.size && !claves.has(claveMaterial(String(f.tipo_de_material ?? '').trim()))) continue
    const nit = String(f.nit_cliente_bot ?? '').replace(/\D/g, '')
    if (nit && !m.has(nit)) m.set(nit, String(f.nombre_del_cliente_bot ?? nit))
  }
  return [...m].map(([nit, nombre]) => ({ nit, nombre }))
}

/** Para el script de cuentas: nombres de cliente distintos en la programación que contienen el texto */
export async function nombresProgramacion(texto: string) {
  const t = normalizarNombre(texto)
  const c = new Map<string, number>()
  for (const f of await filas()) {
    const n = String(f.nombre_del_cliente_o_empresa ?? '').trim()
    if (n && normalizarNombre(n).includes(t)) c.set(n, (c.get(n) ?? 0) + 1)
  }
  return [...c.entries()].sort((a, b) => b[1] - a[1])
}
