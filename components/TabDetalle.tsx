'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useDespachos } from './PortalShell'
import { estadoFila, useProgramacion, type FilaProg } from './useProgramacion'
import { SelectorColumnas, useColumnas, type DefColumna } from './Columnas'
import { bajarExcel, type CeldaExcel } from '@/lib/cliente/excel'
import {
  COLOR_PLANTA, exacto, esTraslado, esMaterial, fechaNum, num, textoCantidad, type Despacho, type Remision,
} from '@/lib/cliente/datos'

const POR_PAGINA = 25

// Remisiones: la tabla muestra una fila por remisión; el Excel, una por línea (material) de la remisión.
interface ColRemision extends DefColumna {
  r?: boolean // alineada a la derecha
  tabla?: (r: Remision, extra: { nueva: boolean; colorDe: (m: string) => string }) => ReactNode
  excel: (d: Despacho) => CeldaExcel
}
// El administrador también ve los traslados entre bodegas: columna con el tipo y la bodega de destino
const COL_TIPO: ColRemision = {
  id: 'tipo', nombre: 'Tipo', tabla: r => (esTraslado(r.lineas[0]) ? `Traslado a ${r.lineas[0].destino}` : 'Despacho'),
  excel: d => (esTraslado(d) ? `Traslado a ${d.destino}` : 'Despacho'),
}
const COLS_REMISION: ColRemision[] = [
  { id: 'fecha', nombre: 'Fecha', tabla: r => fechaNum(r.fecha), excel: d => ({ fecha: d.fecha }) },
  { id: 'hora', nombre: 'Hora', porDefecto: false, soloExcel: true, excel: d => d.hora },
  { id: 'remision', nombre: 'Remisión', tabla: (r, x) => <>{r.remision}{x.nueva && <span className="badge-nuevo">Nuevo</span>}</>, excel: d => d.remision },
  { id: 'planta', nombre: 'Planta', tabla: r => <><span className="punto" style={{ background: COLOR_PLANTA[r.planta] ?? 'var(--p-86)' }} />{r.planta}</>, excel: d => d.planta },
  { id: 'material', nombre: 'Material', tabla: (r, x) => <><span className="punto" style={{ background: x.colorDe((r.lineas.find(esMaterial) ?? r.lineas[0]).material) }} />{r.materiales}</>, excel: d => d.material },
  { id: 'producto', nombre: 'Producto (Novasoft)', soloExcel: true, excel: d => d.producto },
  { id: 'familia', nombre: 'Familia', soloExcel: true, excel: d => d.familia },
  { id: 'cantidad', nombre: 'Cantidad', r: true, tabla: r => textoCantidad(r.cantidad), excel: d => exacto(d.cantidad) },
  { id: 'unidad', nombre: 'Unidad', soloExcel: true, excel: d => d.unidad },
  { id: 'placa', nombre: 'Placa', tabla: r => r.placa || '—', excel: d => d.placa },
]

interface ColProg extends DefColumna {
  r?: boolean
  tabla: (f: FilaProg, x: { U: string; hoy: string; color: (c: string) => string }) => ReactNode
  excel: (f: FilaProg, hoy: string) => CeldaExcel
}
const COLS_PROG = (U: string): ColProg[] => [
  { id: 'fecha', nombre: 'Fecha', tabla: f => fechaNum(f.fecha), excel: f => ({ fecha: f.fecha }) },
  { id: 'material', nombre: 'Material', tabla: (f, x) => <><span className="punto" style={{ background: x.color(f.clave) }} />{f.material}</>, excel: f => f.material },
  { id: 'planta', nombre: 'Planta', tabla: f => f.planta, excel: f => f.planta },
  { id: 'programado', nombre: `Programado (${U})`, r: true, tabla: (f, x) => (f.programado ? `${num(f.programado)} ${x.U}` : '—'), excel: f => exacto(f.programado) },
  { id: 'despachado', nombre: `Despachado (${U})`, r: true, tabla: (f, x) => (f.despachado ? `${num(f.despachado)} ${x.U}` : '—'), excel: f => exacto(f.despachado) },
  { id: 'diferencia', nombre: `Diferencia (${U})`, r: true, tabla: (f, x) => { const d = exacto(f.despachado - f.programado); return d ? <span style={{ color: d < 0 ? 'var(--danger)' : undefined }}>{d > 0 ? '+' : ''}{num(d)} {x.U}</span> : '—' }, excel: f => exacto(f.despachado - f.programado) },
  { id: 'estado', nombre: 'Estado', tabla: (f, x) => { const e = estadoFila(f, x.hoy); return <><span className="punto" style={{ background: e.c }} />{e.t}</> }, excel: (f, hoy) => estadoFila(f, hoy).t },
]

const ICONO_BAJAR = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>

export default function TabDetalle() {
  const { esAdmin, filtrados, remisiones, cargando, nuevas, abrir, colorDe, U } = useDespachos()
  const [modo, setModo] = useState<'remision' | 'programado'>('remision')
  const pg = useProgramacion()
  const [pagina, setPagina] = useState(0)
  const defsRem = useMemo(() => (esAdmin ? [...COLS_REMISION.slice(0, 3), COL_TIPO, ...COLS_REMISION.slice(3)] : COLS_REMISION), [esAdmin])
  const colRem = useColumnas('pcd-columnas-remisiones', defsRem)
  const defsProg = useMemo(() => COLS_PROG(pg.U), [pg.U])
  const colProg = useColumnas('pcd-columnas-programado', defsProg)
  const enTabla = colRem.elegidas.filter(c => c.tabla)
  const colsTabla = enTabla.length ? enTabla : COLS_REMISION.filter(c => c.id === 'remision') // la tabla nunca queda sin columnas

  const bajarRemisiones = () => bajarExcel(
    `mis-despachos_${filtrados.at(-1)?.fecha ?? ''}_${filtrados[0]?.fecha ?? ''}.xlsx`, 'Despachos',
    colRem.elegidas.map(c => c.nombre), filtrados.map(d => colRem.elegidas.map(c => c.excel(d))))
  const bajarProgramado = () => bajarExcel(
    `programado-vs-despachado_${pg.filas.at(-1)?.fecha ?? ''}_${pg.filas[0]?.fecha ?? ''}.xlsx`, 'Programado vs despachado',
    colProg.elegidas.map(c => c.nombre), pg.filas.map(f => colProg.elegidas.map(c => c.excel(f, pg.hoy))))
  useEffect(() => setPagina(0), [filtrados, modo])

  const tot = useMemo(() => {
    const cant: Record<string, number> = {}
    for (const d of filtrados) {
      if (esMaterial(d) && d.unidad === U) cant[U] = (cant[U] ?? 0) + d.cantidad // solo la unidad elegida arriba
    }
    return { cant }
  }, [filtrados, U])

  const n = remisiones.length
  const paginas = Math.max(1, Math.ceil(n / POR_PAGINA))
  const ini = pagina * POR_PAGINA

  return (
    <div className="fact-detalle">
      <div className="resumen-barra">
        <span><strong>{num(remisiones.length)}</strong> remisiones</span>
        <span className="sep" />
        <span><strong>{num(filtrados.length)}</strong> líneas</span>
        <span className="sep" />
        <span>Despachado <strong>{textoCantidad(tot.cant)}</strong></span>
        <div className="ver">
          <button className={modo === 'remision' ? 'on' : ''} onClick={() => setModo('remision')}>Remisiones</button>
          {pg.asignada && <button className={modo === 'programado' ? 'on' : ''} onClick={() => setModo('programado')}>Programado</button>}
        </div>
      </div>

      {modo === 'programado' ? <>
        <div className="table-wrapper">
          <div className="table-header">
            <span className="table-title">Programado vs despachado — por día, material y planta</span>
            <div className="table-header-right">
              <span className="table-count">{pg.cargando ? 'Cargando…' : `${num(pg.filas.length)} filas`}</span>
              <SelectorColumnas col={colProg} />
              <button className="action-btn" disabled={!pg.filas.length} onClick={bajarProgramado} title="Descargar con las columnas elegidas">
                {ICONO_BAJAR}Excel
              </button>
            </div>
          </div>
          {pg.error && !pg.filas.length ? <p className="vacio">{pg.error}</p> : !pg.filas.length ? <p className="vacio">Sin programación ni despachos con estos filtros.</p> : (
            <div className="table-scroll">
              <table className="table tabla-movil tabla-programado">
                <thead><tr>{colProg.elegidas.map(c => <th key={c.id} className={c.r ? 'r' : undefined}>{c.nombre}</th>)}</tr></thead>
                <tbody>
                  {pg.filas.map(f => (
                    <tr key={`${f.fecha}|${f.clave}|${f.planta}`}>
                      {colProg.elegidas.map(c => <td key={c.id} data-l={c.nombre} data-c={c.id} className={c.r ? 'r' : undefined}>{c.tabla(f, { U: pg.U, hoy: pg.hoy, color: pg.colorProg })}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="table-wrapper">
          <div className="table-header">
            <span className="table-title">Próximos servicios programados — de mañana en adelante</span>
            <div className="table-header-right"><span className="table-count">{num(pg.proximos.length)} servicios</span></div>
          </div>
          {!pg.proximos.length ? <p className="vacio">No hay servicios programados de mañana en adelante.</p> : (
            <div className="table-scroll">
              <table className="table tabla-movil">
                <thead><tr><th>Fecha</th><th>Material</th><th>Planta</th><th className="r">Cantidad</th><th>Transporte</th></tr></thead>
                <tbody>
                  {pg.proximos.map((p, i) => (
                    <tr key={i}>
                      <td data-l="Fecha">{fechaNum(p.fecha)}</td>
                      <td data-l="Material"><span className="punto" style={{ background: pg.colorProg(p.clave) }} />{p.material}</td>
                      <td data-l="Planta">{p.planta}</td>
                      <td data-l="Cantidad" className="r">{num(p.cantidad)} {pg.U}</td>
                      <td data-l="Transporte">{p.transporte || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </> : (
      <div className="table-wrapper">
        <div className="table-header">
          <span className="table-title">Remisiones</span>
          <div className="table-header-right">
            <span className="table-count">{cargando ? 'Cargando…' : `${num(n)} remisiones`}</span>
            <SelectorColumnas col={colRem} />
            <button className="action-btn" disabled={!filtrados.length} onClick={bajarRemisiones} title="Descargar con las columnas elegidas (una fila por línea de la remisión)">
              {ICONO_BAJAR}Excel
            </button>
          </div>
        </div>

        {!cargando && n === 0 ? <p className="vacio">No hay despachos con estos filtros.</p> : (
          <div className="table-scroll">
              <table className="table tabla-movil tabla-remisiones">
                <thead><tr>{colsTabla.map(c => <th key={c.id} className={c.r ? 'r' : undefined}>{c.nombre}</th>)}</tr></thead>
                <tbody>
                  {remisiones.slice(ini, ini + POR_PAGINA).map(r => {
                    const nueva = nuevas.has(`${r.planta}|${r.remision}`)
                    return (
                      <tr key={r.planta + r.remision} className={`clickable ${nueva ? 'nueva' : ''}`} onClick={() => abrir(r)}>
                        {colsTabla.map(c => (
                          <td key={c.id} data-l={c.nombre} data-c={c.id} className={[c.r && 'r', (c.id === 'remision' || c.id === 'total') && 'fuerte'].filter(Boolean).join(' ') || undefined}>
                            {c.tabla!(r, { nueva, colorDe })}
                          </td>
                        ))}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
          </div>
        )}

        {paginas > 1 && (
          <div className="table-pagination">
            <button className="page-btn" disabled={pagina === 0} onClick={() => setPagina(p => p - 1)}>‹ Anterior</button>
            <span className="page-info">Página {pagina + 1} de {paginas}</span>
            <button className="page-btn" disabled={pagina >= paginas - 1} onClick={() => setPagina(p => p + 1)}>Siguiente ›</button>
          </div>
        )}
      </div>
      )}
    </div>
  )
}
