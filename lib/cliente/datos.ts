// Tipos y utilidades del navegador (sin nada del servidor).
export type Familia = 'Arena' | 'Grava' | 'Base y sub-base' | 'Material de río' | 'Piedra y otros' | 'Fletes'

export interface Despacho {
  fecha: string
  hora: string
  remision: string
  cliente: string
  planta: string
  producto: string
  material: string
  familia: Familia
  unidad: string
  cantidad: number
  placa: string
  destino: string // traslados entre bodegas (solo administrador): bodega de destino; '' en los despachos a clientes
}

/** Una remisión con todas sus líneas */
export interface Remision {
  remision: string
  fecha: string
  planta: string
  placa: string
  lineas: Despacho[]
  cantidad: Record<string, number> // por unidad, sin fletes
  materiales: string
}

// Materiales: un color vivo propio para cada uno, nunca repetido y sin naranjas ni ámbar.
// Lo usan las barras por día, la torta, la tabla y las tarjetas.
// Si hay más de 20 materiales, se generan tonos distintos saltando la franja de naranjas.
const PALETA_MATERIALES = [
  '#3B82F6', '#10B981', '#EC4899', '#8B5CF6', '#06B6D4', '#84CC16', '#F43F5E', '#6366F1', '#14B8A6', '#D946EF',
  '#0EA5E9', '#22C55E', '#A855F7', '#EAB308', '#64748B', '#EF4444', '#2DD4BF', '#FB7185', '#60A5FA', '#C084FC',
]
/** Color del material número `i` (en orden de cantidad del periodo): distinto para cada `i` */
export function colorMaterial(i: number) {
  if (i < PALETA_MATERIALES.length) return PALETA_MATERIALES[i]
  let tono = Math.round((i * 137.508) % 360) // ángulo áureo: cada tono queda lejos de los anteriores
  if (tono >= 15 && tono <= 50) tono += 60 // sin naranjas
  return `hsl(${tono} 70% ${i % 2 ? 50 : 60}%)`
}
/** Color de la familia para el DOM: variable CSS que cambia con el tema (ver --fam-* en globals.css) */
export const COLOR_FAMILIA: Record<Familia, string> = {
  'Grava': 'var(--fam-grava)', 'Arena': 'var(--fam-arena)', 'Base y sub-base': 'var(--fam-base)',
  'Material de río': 'var(--fam-rio)', 'Piedra y otros': 'var(--fam-piedra)', 'Fletes': 'var(--fam-fletes)',
}
// Colores de planta: variables CSS de la paleta de Gravicon (cambian con el tema). Solo para estilos del DOM, no para ECharts.
export const COLOR_PLANTA: Record<string, string> = { 'Cuncía': 'var(--pl-cuncia)', 'Acacías': 'var(--pl-acacias)', 'Usme': 'var(--pl-usme)' }
export const SUCURSAL: Record<string, string> = { 'Cuncía': '002', 'Acacías': '004', 'Usme': '011' }

export const esTraslado = (d: Despacho) => !!d.destino
export const TIPOS = ['Despachos', 'Traslados']
export const tipoDe = (d: Despacho) => TIPOS[esTraslado(d) ? 1 : 0]
export const esMaterial = (d: Despacho) => d.familia !== 'Fletes' && !!d.unidad

// Nada se redondea: las cantidades salen con todos los decimales que traen Novasoft y Zoho (2 como máximo hoy).
// Los 6 decimales solo limpian el ruido de sumar en binario (4810.059999999995 → 4810.06).
const DECIMALES = 6
export const exacto = (n: number) => +n.toFixed(DECIMALES)
const numFmt = new Intl.NumberFormat('es-CO', { maximumFractionDigits: DECIMALES })
// Un porcentaje puede tener infinitos decimales (1/3): se corta en 2, sin redondear (99,999 % sale 99,99 %, nunca 100 %)
const pctFmt = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2, roundingMode: 'trunc' } as Intl.NumberFormatOptions)
export const num = (n: number) => numFmt.format(n)
export const pct = (n: number) => `${pctFmt.format(exacto(n))} %`

/** Texto seguro dentro de HTML (los tooltips de ECharts con formatter se pintan con innerHTML) */
export const escHtml = (t: unknown) => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

export const nombreMaterial = (s: string) => s.charAt(0) + s.slice(1).toLowerCase()

/** Inicio de los datos del portal: despachos (Novasoft) y programación (Zoho) se muestran desde esta fecha */
export const INICIO_DATOS = '2026-11-01'

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const deIso = (f: string) => new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10))
export const fechaNum = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}`
export const fechaCorta = (f: string) => `${+f.slice(8, 10)} ${MESES[+f.slice(5, 7) - 1].slice(0, 3)}`
export function fechaLarga(f: string) {
  const d = deIso(f)
  return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`
}
export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const hoyIso = () => iso(new Date())

/** Días del rango (incluidos), para que las gráficas muestren también los días sin despachos */
export function diasEntre(desde: string, hasta: string): string[] {
  const out: string[] = []
  for (let d = deIso(desde); iso(d) <= hasta && out.length < 400; d.setDate(d.getDate() + 1)) out.push(iso(d))
  return out
}

export function agruparRemisiones(ls: Despacho[]): Remision[] {
  const g = new Map<string, Despacho[]>()
  for (const l of ls) {
    const k = `${l.planta}|${l.remision}`
    const arr = g.get(k)
    if (arr) arr.push(l)
    else g.set(k, [l])
  }
  return [...g.values()].map(lineas => {
    const l0 = lineas[0]
    const cantidad: Record<string, number> = {}
    // Tal cual viene de Novasoft: un producto sin unidad en la descripción (PIEDRA BOLA, ZARANDEADO 5"…) suma su
    // cantidad sin unidad (clave ''), sin suponer t ni m³. Los fletes no suman.
    for (const l of lineas) if (l.familia !== 'Fletes') cantidad[l.unidad] = (cantidad[l.unidad] ?? 0) + l.cantidad
    return {
      remision: l0.remision, fecha: l0.fecha, planta: l0.planta, placa: l0.placa, lineas, cantidad,
      materiales: [...new Set(lineas.filter(esMaterial).map(l => nombreMaterial(l.material)))].join(', ') || nombreMaterial(l0.material),
    }
  }).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.remision.localeCompare(a.remision))
}

export const textoCantidad = (c: Record<string, number>) =>
  Object.entries(c).map(([u, n]) => u ? `${num(n)} ${u}` : num(n)).join(' · ') || '—'

// ---------------------------------------------------------------- Días hábiles en Colombia
/** Domingo de Pascua (algoritmo de Meeus/Jones/Butcher) */
function pascua(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(y, mes - 1, dia)
}
const cacheFestivos = new Map<number, Set<string>>()
/** Festivos de Colombia (Ley 51 de 1983, «Ley Emiliani»: varios se corren al lunes siguiente) */
function festivosColombia(y: number): Set<string> {
  const c = cacheFestivos.get(y)
  if (c) return c
  const lunes = (d: Date) => { const r = new Date(d); r.setDate(r.getDate() + ((8 - r.getDay()) % 7)); return r }
  const mas = (d: Date, n: number) => { const r = new Date(d); r.setDate(r.getDate() + n); return r }
  const p = pascua(y)
  const fechas = [
    new Date(y, 0, 1), new Date(y, 4, 1), new Date(y, 6, 20), new Date(y, 7, 7), new Date(y, 11, 8), new Date(y, 11, 25),
    ...[[0, 6], [2, 19], [5, 29], [7, 15], [9, 12], [10, 1], [10, 11]].map(([m, d]) => lunes(new Date(y, m, d))),
    mas(p, -3), mas(p, -2), lunes(mas(p, 39)), lunes(mas(p, 60)), lunes(mas(p, 68)),
  ]
  const s = new Set(fechas.map(iso))
  cacheFestivos.set(y, s)
  return s
}
/** Día de operación de las plantas: lunes a sábado que no sea festivo */
export const esDiaHabil = (f: string) => new Date(f + 'T12:00:00').getDay() !== 0 && !festivosColombia(+f.slice(0, 4)).has(f)

/** Meses (AAAA-MM) entre dos fechas AAAA-MM-DD, ambos incluidos */
export function mesesEntre(desde: string, hasta: string): string[] {
  const r: string[] = []
  if (!desde || !hasta || desde > hasta) return r
  let [a, m] = [+desde.slice(0, 4), +desde.slice(5, 7)]
  const fin = hasta.slice(0, 7)
  for (let k = `${a}-${String(m).padStart(2, '0')}`; k <= fin; k = `${a}-${String(m).padStart(2, '0')}`) {
    r.push(k)
    if (++m > 12) { m = 1; a++ }
  }
  return r
}
/** «nov 2026» a partir de AAAA-MM */
export const mesCorto = (k: string) => `${MESES[+k.slice(5, 7) - 1].slice(0, 3)} ${k.slice(0, 4)}`

/**
 * Clave de material común a la programación (Zoho) y a los despachos (Novasoft), para comparar lo programado
 * con lo despachado. Novasoft no distingue «Monogranular» ni «Gradada», así que esas variantes van con su tamaño.
 *   Zoho «Grava ½», «Grava 1” Monogranular»   → «GRAVA 1/2», «GRAVA 1»
 *   Novasoft «GRAVA DE 1/2», «ARENA LAVADA»   → «GRAVA 1/2», «ARENA»
 */
export function claveMaterial(s: string): string {
  let t = String(s ?? '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/½/g, '1/2').replace(/¾/g, '3/4').replace(/[”"″']/g, '')
    .replace(/\b(MONOGRANULAR|GRADADA|LAVADA)\b/g, '').replace(/\bDE\b/g, '').replace(/\s+/g, ' ').trim()
  t = t.replace(/^GRAVA (\d)/, 'GRAVA $1')
  return t
}

