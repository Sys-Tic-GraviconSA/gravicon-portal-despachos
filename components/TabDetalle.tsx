'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useDespachos } from './PortalShell'
import { estadoFila, useProgramacion, type FilaProg } from './useProgramacion'
import { SelectorColumnas, bajarCsv, useColumnas, type DefColumna } from './Columnas'
import {
  COLOR_PLANTA, celdaCsv, esMaterial, fechaNum, num, pesos, textoCantidad, type Despacho, type Remision,
} from '@/lib/cliente/datos'

const POR_PAGINA = 25

const coma = (n: number) => String(+n.toFixed(2)).replace('.', ',')

// Remisiones: la tabla muestra una fila por remisión; el Excel, una por línea (material) de la remisión.
interface ColRemision extends DefColumna {
  r?: boolean // alineada a la derecha
  tabla?: (r: Remision, extra: { nueva: boolean; colorDe: (m: string) => string }) => ReactNode
  excel: (d: Despacho) => string | number
}
const COLS_REMISION: ColRemision[] = [
  { id: 'fecha', nombre: 'Fecha', tabla: r => fechaNum(r.fecha), excel: d => fechaNum(d.fecha) },
  { id: 'hora', nombre: 'Hora', porDefecto: false, soloExcel: true, excel: d => d.hora },
  { id: 'remision', nombre: 'Remisión', tabla: (r, x) => <>{r.remision}{x.nueva && <span className="badge-nuevo">Nuevo</span>}</>, excel: d => d.remision },
  { id: 'planta', nombre: 'Planta', tabla: r => <><span className="punto" style={{ background: COLOR_PLANTA[r.planta] ?? 'var(--p-86)' }} />{r.planta}</>, excel: d => d.planta },
  { id: 'material', nombre: 'Material', tabla: (r, x) => <><span className="punto" style={{ background: x.colorDe((r.lineas.find(esMaterial) ?? r.lineas[0]).material) }} />{r.materiales}</>, excel: d => d.material },
  { id: 'item', nombre: 'Ítem', soloExcel: true, excel: d => d.item },
  { id: 'producto', nombre: 'Producto (Novasoft)', soloExcel: true, excel: d => d.producto },
  { id: 'familia', nombre: 'Familia', soloExcel: true, excel: d => d.familia },
  { id: 'cantidad', nombre: 'Cantidad', r: true, tabla: r => textoCantidad(r.cantidad), excel: d => coma(d.cantidad) },
  { id: 'unidad', nombre: 'Unidad', soloExcel: true, excel: d => d.unidad },
  { id: 'placa', nombre: 'Placa', tabla: r => r.placa || '—', excel: d => d.placa },
  { id: 'titulo', nombre: 'Título minero', tabla: r => r.tituloMinero || '—', excel: d => d.tituloMinero },
  { id: 'precio', nombre: 'Precio unitario', soloExcel: true, r: true, excel: d => coma(d.precio) },
  { id: 'total', nombre: 'Valor', r: true, tabla: r => pesos(r.total), excel: d => coma(d.total) },
]

interface ColProg extends DefColumna {
  r?: boolean
  tabla: (f: FilaProg, x: { U: string; hoy: string; color: (c: string) => string }) => ReactNode
  excel: (f: FilaProg, hoy: string) => string | number
}
const COLS_PROG = (U: string): ColProg[] => [
  { id: 'fecha', nombre: 'Fecha', tabla: f => fechaNum(f.fecha), excel: f => fechaNum(f.fecha) },
  { id: 'material', nombre: 'Material', tabla: (f, x) => <><span className="punto" style={{ background: x.color(f.clave) }} />{f.material}</>, excel: f => f.material },
  { id: 'planta', nombre: 'Planta', tabla: f => f.planta, excel: f => f.planta },
  { id: 'programado', nombre: `Programado (${U})`, r: true, tabla: (f, x) => (f.programado ? `${num(f.programado, 1)} ${x.U}` : '—'), excel: f => coma(f.programado) },
  { id: 'despachado', nombre: `Despachado (${U})`, r: true, tabla: (f, x) => (f.despachado ? `${num(f.despachado, 1)} ${x.U}` : '—'), excel: f => coma(f.despachado) },
  { id: 'diferencia', nombre: `Diferencia (${U})`, r: true, tabla: (f, x) => { const d = f.despachado - f.programado; return d ? <span style={{ color: d < 0 ? 'var(--danger)' : undefined }}>{d > 0 ? '+' : ''}{num(d, 1)} {x.U}</span> : '—' }, excel: f => coma(f.despachado - f.programado) },
  { id: 'estado', nombre: 'Estado', tabla: (f, x) => { const e = estadoFila(f, x.hoy); return <><span className="punto" style={{ background: e.c }} />{e.t}</> }, excel: (f, hoy) => estadoFila(f, hoy).t },
]

const ICONO_BAJAR = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>

export default function TabDetalle() {
  const { filtrados, remisiones, cargando, nuevas, abrir, colorDe, U } = useDespachos()
  const [modo, setModo] = useState<'remision' | 'programado'>('remision')
  const pg = useProgramacion()
  const [pagina, setPagina] = useState(0)
  const colRem = useColumnas('pcd-columnas-remisiones', COLS_REMISION)
  const defsProg = useMemo(() => COLS_PROG(pg.U), [pg.U])
  const colProg = useColumnas('pcd-columnas-programado', defsProg)
  const enTabla = colRem.elegidas.filter(c => c.tabla)
  const colsTabla = enTabla.length ? enTabla : COLS_REMISION.filter(c => c.id === 'remision') // la tabla nunca queda sin columnas

  const bajarRemisiones = () => bajarCsv(
    [colRem.elegidas.map(c => c.nombre), ...filtrados.map(d => colRem.elegidas.map(c => c.excel(d)))],
    `mis-despachos_${filtrados.at(-1)?.fecha ?? ''}_${filtrados[0]?.fecha ?? ''}.csv`, celdaCsv)
  const bajarProgramado = () => bajarCsv(
    [colProg.elegidas.map(c => c.nombre), ...pg.filas.map(f => colProg.elegidas.map(c => c.excel(f, pg.hoy)))],
    `programado-vs-despachado_${pg.filas.at(-1)?.fecha ?? ''}_${pg.filas[0]?.fecha ?? ''}.csv`, celdaCsv)
  useEffect(() => setPagina(0), [filtrados, modo])

  const tot = useMemo(() => {
    const cant: Record<string, number> = {}
    let valor = 0
    for (const d of filtrados) {
      valor += d.total
      if (esMaterial(d) && d.unidad === U) cant[U] = (cant[U] ?? 0) + d.cantidad // solo la unidad elegida arriba
    }
    return { cant, valor }
  }, [filtrados, U])

  const n = remisiones.length
  const paginas = Math.max(1, Math.ceil(n / POR_PAGINA))
  const ini = pagina * POR_PAGINA

  return (
    <div className="fact-detalle">
      <div className="resumen-barra">
        <span><strong>{num(remisiones.length, 0)}</strong> remisiones</span>
        <span className="sep" />
        <span><strong>{num(filtrados.length, 0)}</strong> líneas</span>
        <span className="sep" />
        <span>Valor <strong>{pesos(tot.valor)}</strong></span>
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
              <span className="table-count">{pg.cargando ? 'Cargando…' : `${num(pg.filas.length, 0)} filas`}</span>
              <SelectorColumnas col={colProg} />
              <button className="action-btn" disabled={!pg.filas.length} onClick={bajarProgramado} title="Descargar con las columnas elegidas">
                {ICONO_BAJAR}Excel
              </button>
            </div>
          </div>
          {pg.error && !pg.filas.length ? <p className="vacio">{pg.error}</p> : !pg.filas.length ? <p className="vacio">Sin programación ni despachos con estos filtros.</p> : (
            <div className="table-scroll">
              <table className="table tabla-movil">
                <thead><tr>{colProg.elegidas.map(c => <th key={c.id} className={c.r ? 'r' : undefined}>{c.nombre}</th>)}</tr></thead>
                <tbody>
                  {pg.filas.map(f => (
                    <tr key={`${f.fecha}|${f.clave}|${f.planta}`}>
                      {colProg.elegidas.map(c => <td key={c.id} data-l={c.nombre} className={c.r ? 'r' : undefined}>{c.tabla(f, { U: pg.U, hoy: pg.hoy, color: pg.colorProg })}</td>)}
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
            <div className="table-header-right"><span className="table-count">{num(pg.proximos.length, 0)} servicios</span></div>
          </div>
          {!pg.proximos.length ? <p className="vacio">No hay servicios programados de mañana en adelante.</p> : (
            <div className="table-scroll">
              <table className="table">
                <thead><tr><th>Fecha</th><th>Material</th><th>Planta</th><th className="r">Cantidad</th><th>Transporte</th></tr></thead>
                <tbody>
                  {pg.proximos.map((p, i) => (
                    <tr key={i}>
                      <td data-l="Fecha">{fechaNum(p.fecha)}</td>
                      <td data-l="Material"><span className="punto" style={{ background: pg.colorProg(p.clave) }} />{p.material}</td>
                      <td data-l="Planta">{p.planta}</td>
                      <td data-l="Cantidad" className="r">{num(p.cantidad, 1)} {pg.U}</td>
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
          <span className="table-title">Remisiones — haga clic en una fila para ver la remisión</span>
          <div className="table-header-right">
            <span className="table-count">{cargando ? 'Cargando…' : `${num(n, 0)} remisiones`}</span>
            <SelectorColumnas col={colRem} />
            <button className="action-btn" disabled={!filtrados.length} onClick={bajarRemisiones} title="Descargar con las columnas elegidas (una fila por línea de la remisión)">
              {ICONO_BAJAR}Excel
            </button>
          </div>
        </div>

        {!cargando && n === 0 ? <p className="vacio">No hay despachos con estos filtros.</p> : (
          <div className="table-scroll">
              <table className="table tabla-movil">
                <thead><tr>{colsTabla.map(c => <th key={c.id} className={c.r ? 'r' : undefined}>{c.nombre}</th>)}</tr></thead>
                <tbody>
                  {remisiones.slice(ini, ini + POR_PAGINA).map(r => {
                    const nueva = nuevas.has(`${r.planta}|${r.remision}`)
                    return (
                      <tr key={r.planta + r.remision} className={`clickable ${nueva ? 'nueva' : ''}`} onClick={() => abrir(r)}>
                        {colsTabla.map(c => (
                          <td key={c.id} data-l={c.nombre} className={[c.r && 'r', (c.id === 'remision' || c.id === 'total') && 'fuerte'].filter(Boolean).join(' ') || undefined}>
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
