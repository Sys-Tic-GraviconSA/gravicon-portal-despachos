import { strToU8, zipSync } from 'fflate'

/**
 * Archivo de Excel (.xlsx) con una hoja: encabezado con color, fijo y con filtros; números como números y fechas
 * como fechas, para poder sumar y ordenar. Los textos nunca se guardan como fórmula.
 */
export type CeldaExcel = string | number | { fecha: string } // fecha: AAAA-MM-DD

const xml = (t: string) => t.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** 0 → A, 26 → AA */
function letra(i: number): string {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s
  return s
}
/** Días desde el 30/12/1899, que es como Excel guarda las fechas */
const serial = (f: string) => Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10)) / 86_400_000 + 25_569

// Estilos (posición en cellXfs): 1 encabezado, 2 fecha, 3 número con 2 decimales, 4 número con todos sus decimales
const ESTILOS = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF04042B"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf xfId="0" numFmtId="164" applyNumberFormat="1"/><xf xfId="0" numFmtId="4" applyNumberFormat="1"/><xf xfId="0" numFmtId="0"/></cellXfs></styleSheet>`

export function crearExcel(hoja: string, encabezado: string[], filas: CeldaExcel[][]): Uint8Array<ArrayBuffer> {
  const anchos = encabezado.map(h => h.length + 4)
  const celda = (v: CeldaExcel, c: number, f: number) => {
    const ref = `r="${letra(c)}${f}"`
    anchos[c] = Math.max(anchos[c], Math.min(60, (typeof v === 'object' ? 10 : String(v).length) + 3))
    if (typeof v === 'object') return v.fecha ? `<c ${ref} s="2"><v>${serial(v.fecha)}</v></c>` : ''
    if (typeof v === 'number') return `<c ${ref} s="${/\.\d{3}/.test(String(v)) ? 4 : 3}"><v>${v}</v></c>`
    return v ? `<c ${ref} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>` : ''
  }
  const cuerpo = filas.map((fila, i) => `<row r="${i + 2}">${fila.map((v, c) => celda(v, c, i + 2)).join('')}</row>`).join('')
  const cab = encabezado.map((h, c) => `<c r="${letra(c)}1" s="1" t="inlineStr"><is><t>${xml(h)}</t></is></c>`).join('')
  const rango = `A1:${letra(encabezado.length - 1)}${filas.length + 1}`
  const nombre = xml(hoja.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))
  const ini = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  const ns = 'http://schemas.openxmlformats.org'
  const partes: Record<string, string> = {
    '[Content_Types].xml': `<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><sheets><sheet name="${nombre}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${ns}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': ESTILOS,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${ns}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${anchos.map((a, c) => `<col min="${c + 1}" max="${c + 1}" width="${a}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${cab}</row>${cuerpo}</sheetData><autoFilter ref="${rango}"/></worksheet>`,
  }
  return zipSync(Object.fromEntries(Object.entries(partes).map(([k, v]) => [k, strToU8(ini + v)]))) as Uint8Array<ArrayBuffer>
}

/** Descarga la hoja como archivo .xlsx */
export function bajarExcel(archivo: string, hoja: string, encabezado: string[], filas: CeldaExcel[][]) {
  const blob = new Blob([crearExcel(hoja, encabezado, filas)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = archivo
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
