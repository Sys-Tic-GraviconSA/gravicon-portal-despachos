'use client'

import { useEffect, useMemo, useState } from 'react'
import { useDespachos } from './PortalShell'
import { estadoFila, useProgramacion, type FilaProg } from './useProgramacion'
import {
  COLOR_PLANTA, esMaterial, fechaNum, num, pesos, textoCantidad, type Despacho,
} from '@/lib/cliente/datos'

const POR_PAGINA = 25

function descargarCsvProg(filas: FilaProg[], U: string, hoy: string) {
  const c = (n: number) => String(+n.toFixed(2)).replace('.', ',')
  const lineas = [['Fecha', 'Material', 'Planta', `Programado (${U})`, `Despachado (${U})`, `Diferencia (${U})`, 'Estado'],
    ...filas.map(f => [fechaNum(f.fecha), f.material, f.planta, c(f.programado), c(f.despachado), c(f.despachado - f.programado), estadoFila(f, hoy).t])]
    .map(l => l.map(v => (/[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(';'))
  const blob = new Blob(['\ufeff' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `programado-vs-despachado_${filas.at(-1)?.fecha ?? ''}_${filas[0]?.fecha ?? ''}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

function descargarCsv(filas: Despacho[]) {
  const cab = ['Fecha', 'Remisión', 'Planta', 'Ítem', 'Producto', 'Familia', 'Cantidad', 'Unidad', 'Placa', 'Título minero', 'Precio unitario', 'Total']
  const esc = (v: string | number) => { const s = String(v); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  const c = (n: number) => String(n).replace('.', ',')
  const lineas = [cab, ...filas.map(f => [fechaNum(f.fecha), f.remision, f.planta, f.item, f.producto, f.familia, c(f.cantidad), f.unidad, f.placa, f.tituloMinero, c(f.precio), c(f.total)])]
    .map(l => l.map(esc).join(';'))
  const blob = new Blob(['﻿' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `mis-despachos_${filas.at(-1)?.fecha ?? ''}_${filas[0]?.fecha ?? ''}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

export default function TabDetalle() {
  const { filtrados, remisiones, cargando, nuevas, abrir, colorDe, U } = useDespachos()
  const [modo, setModo] = useState<'remision' | 'programado'>('remision')
  const pg = useProgramacion()
  const [pagina, setPagina] = useState(0)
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
              <button className="action-btn" disabled={!pg.filas.length} onClick={() => descargarCsvProg(pg.filas, pg.U, pg.hoy)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
                Excel
              </button>
            </div>
          </div>
          {pg.error && !pg.filas.length ? <p className="vacio">{pg.error}</p> : !pg.filas.length ? <p className="vacio">Sin programación ni despachos con estos filtros.</p> : (
            <div className="table-scroll">
              <table className="table">
                <thead><tr><th>Fecha</th><th>Material</th><th>Planta</th><th className="r">Programado</th><th className="r">Despachado</th><th className="r">Diferencia</th><th>Estado</th></tr></thead>
                <tbody>
                  {pg.filas.map(f => {
                    const e = estadoFila(f, pg.hoy)
                    const dif = f.despachado - f.programado
                    return (
                      <tr key={`${f.fecha}|${f.clave}|${f.planta}`}>
                        <td data-l="Fecha">{fechaNum(f.fecha)}</td>
                        <td data-l="Material"><span className="punto" style={{ background: pg.colorProg(f.clave) }} />{f.material}</td>
                        <td data-l="Planta">{f.planta}</td>
                        <td data-l="Programado" className="r">{f.programado ? `${num(f.programado, 1)} ${pg.U}` : '—'}</td>
                        <td data-l="Despachado" className="r">{f.despachado ? `${num(f.despachado, 1)} ${pg.U}` : '—'}</td>
                        <td data-l="Diferencia" className="r" style={{ color: dif < 0 ? 'var(--danger)' : undefined }}>{dif ? `${dif > 0 ? '+' : ''}${num(dif, 1)} ${pg.U}` : '—'}</td>
                        <td data-l="Estado"><span className="punto" style={{ background: e.c }} />{e.t}</td>
                      </tr>
                    )
                  })}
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
            <button className="action-btn" disabled={!filtrados.length} onClick={() => descargarCsv(filtrados)}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
              Excel
            </button>
          </div>
        </div>

        {!cargando && n === 0 ? <p className="vacio">No hay despachos con estos filtros.</p> : (
          <div className="table-scroll">
              <table className="table tabla-movil">
                <thead><tr><th>Fecha</th><th>Remisión</th><th>Planta</th><th>Material</th><th className="r">Cantidad</th><th>Placa</th><th>Título minero</th><th className="r">Valor</th></tr></thead>
                <tbody>
                  {remisiones.slice(ini, ini + POR_PAGINA).map(r => {
                    const nueva = nuevas.has(`${r.planta}|${r.remision}`)
                    return (
                      <tr key={r.planta + r.remision} className={`clickable ${nueva ? 'nueva' : ''}`} onClick={() => abrir(r)}>
                        <td data-l="Fecha">{fechaNum(r.fecha)}</td>
                        <td data-l="Remisión" className="fuerte">{r.remision}{nueva && <span className="badge-nuevo">Nuevo</span>}</td>
                        <td data-l="Planta"><span className="punto" style={{ background: COLOR_PLANTA[r.planta] ?? 'var(--p-86)' }} />{r.planta}</td>
                        <td data-l="Material"><span className="punto" style={{ background: colorDe((r.lineas.find(esMaterial) ?? r.lineas[0]).material) }} />{r.materiales}</td>
                        <td data-l="Cantidad" className="r">{textoCantidad(r.cantidad)}</td>
                        <td data-l="Placa">{r.placa || '—'}</td>
                        <td data-l="Título minero">{r.tituloMinero || '—'}</td>
                        <td data-l="Valor" className="r fuerte">{pesos(r.total)}</td>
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
