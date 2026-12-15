import { sheets, libroDespachos, hojaDespachos, conReintentos } from './google'
import { env } from './env'
import { normalizarNit } from './usuarios'
import { INICIO_DATOS } from '../cliente/datos'

/**
 * Lo único que el cliente ve de cada línea de despacho. Precio, valor, Observación, Ficha, Transportador,
 * centro de costo, título minero, etc. son internos y nunca salen del servidor.
 */
export interface Despacho {
  fecha: string    // YYYY-MM-DD
  hora: string     // HH:MM o ''
  remision: string
  cliente: string  // nombre del cliente en Novasoft (el dueño del NIT de la remisión)
  planta: string
  producto: string // como viene en Novasoft, p. ej. 'GRAVA DE 1/2 TN'
  material: string // sin unidad: 'GRAVA DE 1/2'
  familia: Familia
  unidad: string   // 't', 'm³' o '' (fletes y otros servicios)
  cantidad: number
  placa: string
  /** Traslados entre bodegas de Gravicon (solo los ve el administrador): bodega de destino; '' en los despachos */
  destino: string
}

export type Familia = 'Arena' | 'Grava' | 'Base y sub-base' | 'Material de río' | 'Piedra y otros' | 'Fletes'

// Mismas reglas que Gravicon-Vision (api/_lib/facturacion.ts)
function familia(desc: string): Familia {
  const d = desc.toUpperCase()
  if (d.includes('FLETE')) return 'Fletes'
  if (d.startsWith('ARENA')) return 'Arena'
  if (d.startsWith('GRAVA')) return 'Grava'
  if (d.includes('BASE')) return 'Base y sub-base'
  if (d.includes('MATERIAL DE RIO') || d.includes('ZARANDEADO')) return 'Material de río'
  return 'Piedra y otros'
}
/**
 * «FLETE HOLCIM» es el transporte del material que ya va en otra línea de la misma remisión, con la misma cantidad:
 * no es un material y no se muestra en el portal.
 */
const esFleteHolcim = (desc: string) => /FLETE.*HOLCIM/i.test(desc)
const material = (desc: string) => desc.replace(/\s+(M3|M4|TN|TON)(\s+C)?"?$/i, '').replace(/^GRAVA (?=\d)/, 'GRAVA DE ').trim()

/** Bodegas de destino de los traslados (las mismas de Gravicon-Vision) */
const BODEGAS: Record<string, string> = {
  B15: 'Usme', B16: 'Villavicencio', B17: 'Acacías', B18: 'Restrepo', B19: 'Puerto Concordia', B20: 'Puerto Gaitán',
}
const nombreBodega = (b: string) => (!b || b === '0' ? 'Sin bodega' : BODEGAS[b] ? `${BODEGAS[b]} (${b})` : b)
/** Por traslado también se mueven repuestos (rodamientos, filtros…): solo cuentan los agregados */
const esAgregado = (desc: string) => !['Piedra y otros', 'Fletes'].includes(familia(desc)) || /PIEDRA|POLVILLO|RECEBO|TRITURADO|ROCA/i.test(desc)

const PLANTAS: Record<string, string> = { '002': 'Cuncía', '004': 'Acacías', '011': 'Usme' }

/**
 * Caché en memoria de la pestaña Despachos.
 * - `revisado`: última vez que se comprobó si la hoja cambió. Cada CACHE_TTL segundos (default 30) se lee
 *   solo la fila de encabezados, que trae la celda «Actualizado: AAAA-MM-DD HH:MM» que escribe novasoft_reportes
 *   en cada carga. Si esa celda no cambió, se siguen usando los datos en memoria; si cambió, se relee la pestaña.
 * - `leido`: última lectura completa. Pasados 15 min se relee completa aunque la celda no haya cambiado
 *   (por si alguien edita la hoja a mano).
 */
interface Cache { porNit: Map<string, Despacho[]>; traslados: Despacho[]; nombres: Map<string, string>; color: Map<string, number>; actualizado: string; revisado: number; leido: number }
let cache: Cache | null = null
let enCurso: Promise<Cache> | null = null
const RELECTURA_MAX_MS = 15 * 60_000
const revisarCadaMs = () => Math.max(15, Number(env('CACHE_TTL', '30')) || 30) * 1000
const celdaActualizado = (cab: unknown[]) => txt(cab.find(h => txt(h).startsWith('Actualizado:'))).replace('Actualizado:', '').trim()

const num = (v: unknown) => (typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.')) || 0)
const txt = (v: unknown) => String(v ?? '').trim()

function fechaIso(v: unknown): { fecha: string; hora: string } | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?/.exec(txt(v))
  return m ? { fecha: `${m[3]}-${m[2]}-${m[1]}`, hora: m[4] ? `${m[4]}:${m[5]}` : '' } : null
}

function unidad(producto: string): string {
  const d = producto.toUpperCase()
  if (d.includes('FLETE')) return ''
  if (/\b(TN|TON)\b/.test(d)) return 't'
  if (/\bM[34]\b/.test(d)) return 'm³'
  return ''
}

async function cargar(): Promise<Cache> {
  const r = await conReintentos(() => sheets().spreadsheets.values.get({
    spreadsheetId: libroDespachos(),
    range: `'${hojaDespachos()}'`,
    valueRenderOption: 'UNFORMATTED_VALUE',
  }, { timeout: 20_000 }))
  const filas = (r.data.values ?? []) as unknown[][]
  const cab = (filas[0] ?? []).map(h => txt(h))
  const col = (nombre: string) => {
    const i = cab.findIndex(h => h.toLowerCase() === nombre.toLowerCase())
    if (i < 0) throw new Error(`La pestaña ${hojaDespachos()} no tiene la columna "${nombre}"`)
    return i
  }
  const c = {
    fecha: col('Fecha'), subtipo: col('Subtipo'), remision: col('Remision'), nit: col('NIT cliente'),
    descripcion: col('Descripcion'), cantidad: col('Cantidad'), placa: col('Placa'), sucursal: col('Sucursal'),
    cliente: col('Cliente'), bodega: col('Bodega destino'),
  }
  const actualizado = celdaActualizado(cab)

  const porNit = new Map<string, Despacho[]>()
  const traslados: Despacho[] = [] // aparte de porNit: no son de ningún cliente y ninguna cuenta de cliente los recibe
  const nombres = new Map<string, string>() // NIT -> nombre en Novasoft (solo para la lista de clientes del administrador)
  for (const f of filas.slice(1)) {
    const traslado = txt(f[c.subtipo]).padStart(3, '0') === '003'
    const nit = normalizarNit(f[c.nit])
    const fh = fechaIso(f[c.fecha])
    if ((!nit && !traslado) || !fh || fh.fecha < INICIO_DATOS) continue
    const producto = txt(f[c.descripcion])
    if (esFleteHolcim(producto) || (traslado && !esAgregado(producto))) continue
    const d: Despacho = {
      ...fh,
      remision: txt(f[c.remision]),
      cliente: traslado ? '' : txt(f[c.cliente]),
      planta: PLANTAS[txt(f[c.sucursal])] ?? txt(f[c.sucursal]),
      producto,
      material: material(producto),
      familia: familia(producto),
      unidad: unidad(producto),
      cantidad: num(f[c.cantidad]),
      placa: txt(f[c.placa]).toUpperCase(),
      destino: traslado ? nombreBodega(txt(f[c.bodega]).toUpperCase()) : '',
    }
    if (traslado) { traslados.push(d); continue }
    let lista = porNit.get(nit)
    if (!lista) porNit.set(nit, (lista = []))
    if (!nombres.has(nit)) nombres.set(nit, txt(f[c.cliente]))
    lista.push(d)
  }
  // Número de color fijo por material, el mismo para todos los clientes y cualquier filtro:
  // orden de primera aparición en la hoja (fecha más antigua y, a igual fecha, alfabético).
  // Un material nuevo recibe el siguiente número, sin mover el de los demás.
  const primera = new Map<string, string>()
  for (const lista of porNit.values()) for (const d of lista) {
    const f = primera.get(d.material)
    if (!f || d.fecha < f) primera.set(d.material, d.fecha)
  }
  const color = new Map([...primera.entries()].sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0])).map(([m], i) => [m, i]))
  for (const d of traslados) if (!color.has(d.material)) color.set(d.material, color.size) // sin mover los colores de los clientes
  for (const lista of porNit.values()) {
    lista.sort((a, b) => (b.fecha + b.hora + b.remision).localeCompare(a.fecha + a.hora + a.remision))
  }
  const ahora = Date.now()
  return { porNit, traslados, nombres, color, actualizado, revisado: ahora, leido: ahora }
}

/** Lee solo la fila de encabezados: es la forma barata de saber si la hoja cambió */
async function actualizadoEnHoja(): Promise<string> {
  const r = await conReintentos(() => sheets().spreadsheets.values.get({
    spreadsheetId: libroDespachos(),
    range: `'${hojaDespachos()}'!1:1`,
    valueRenderOption: 'UNFORMATTED_VALUE',
  }, { timeout: 10_000 }))
  return celdaActualizado((r.data.values?.[0] ?? []) as unknown[])
}

async function revisar(anterior: Cache | null): Promise<Cache> {
  if (anterior && Date.now() - anterior.leido < RELECTURA_MAX_MS) {
    const marca = await actualizadoEnHoja()
    if (marca && marca === anterior.actualizado) {
      anterior.revisado = Date.now()
      return anterior
    }
  }
  return cargar()
}

async function datos(): Promise<Cache> {
  if (cache && Date.now() - cache.revisado < revisarCadaMs()) return cache
  enCurso ??= revisar(cache).then(d => (cache = d)).catch(e => {
    // Google no respondió: se sirven los datos anteriores y se reintenta en 15 s
    if (cache) {
      console.error('despachos: no se pudo revisar la hoja, uso los datos anteriores:', (e as Error).message)
      cache.revisado = Date.now() - revisarCadaMs() + 15_000
      return cache
    }
    throw e
  }).finally(() => { enCurso = null })
  return enCurso
}

/** Filtros puestos en el portal; una lista vacía = sin filtro */
export interface FiltrosClientes { desde: string; hasta: string; plantas: string[]; materiales: string[] }

/** NIT y nombre de los clientes que tienen despachos con esos filtros (lista del administrador). */
export async function clientesDespachos(q: FiltrosClientes): Promise<{ nit: string; nombre: string }[]> {
  const d = await datos()
  const cumple = (x: Despacho) => (!q.desde || x.fecha >= q.desde) && (!q.hasta || x.fecha <= q.hasta)
    && (!q.plantas.length || q.plantas.includes(x.planta)) && (!q.materiales.length || q.materiales.includes(x.material))
  return [...d.nombres].filter(([nit]) => d.porNit.get(nit)?.some(cumple)).map(([nit, nombre]) => ({ nit, nombre: nombre || nit }))
}

/** Despachos de los NIT dados; `todos` (solo el administrador) trae los de todos los clientes y los traslados entre bodegas. */
export async function despachosDe(nits: string[] | 'todos', desde?: string, hasta?: string) {
  const d = await datos()
  let lista = nits === 'todos' ? [...d.porNit.values(), d.traslados].flat() : nits.flatMap(n => d.porNit.get(n) ?? [])
  // Color de cada material del cliente (de todo su historial, no solo del rango pedido)
  const colores: Record<string, number> = {}
  for (const x of lista) colores[x.material] ??= d.color.get(x.material) ?? 0
  if (desde) lista = lista.filter(x => x.fecha >= desde)
  if (hasta) lista = lista.filter(x => x.fecha <= hasta)
  if (nits === 'todos' || nits.length > 1) lista.sort((a, b) => (b.fecha + b.hora + b.remision).localeCompare(a.fecha + a.hora + a.remision))
  return { despachos: lista, colores, actualizado: d.actualizado }
}
