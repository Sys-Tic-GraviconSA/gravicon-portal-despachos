'use client'

import { useDespachos } from './PortalShell'
import { useEffect, useMemo, useRef } from 'react'
import {
  SUCURSAL, esMaterial, fechaLarga, fechaNum, nombreMaterial, num, pesos, textoCantidad,
  type Remision,
} from '@/lib/cliente/datos'

/**
 * Documento de una remisión (mismo diseño que la remisión de Gravicon-Vision): a la izquierda el documento con
 * encabezado, datos, tabla de material y firmas; a la derecha, las demás remisiones del periodo para saltar entre
 * ellas. Se cierra con ✕, clic fuera o Esc. «Imprimir» imprime solo el documento.
 */
export default function RemisionModal({ abierta, remisiones, cliente, alAbrir, alCerrar }: {
  abierta: Remision | null
  remisiones: Remision[]
  cliente: string
  alAbrir: (r: Remision) => void
  alCerrar: () => void
}) {
  const { colorDe } = useDespachos()
  const cerrarRef = useRef<HTMLButtonElement>(null)
  const listaRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!abierta) return
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') alCerrar() }
    document.addEventListener('keydown', tecla)
    document.body.style.overflow = 'hidden'
    cerrarRef.current?.focus()
    return () => { document.removeEventListener('keydown', tecla); document.body.style.overflow = '' }
  }, [abierta, alCerrar])

  // La remisión abierta queda visible en la lista lateral
  useEffect(() => {
    listaRef.current?.querySelector('.crono-item.activo')?.scrollIntoView({ block: 'nearest' })
  }, [abierta])

  // Totales del periodo en dos filas: remisiones y valor; toneladas y metros cúbicos (cada unidad aparte, nunca se suman)
  // y valor. Lo que viene de Novasoft sin unidad solo sale si lo hay, también aparte.
  const tot = useMemo(() => {
    const cant: Record<string, number> = {}
    let valor = 0
    for (const r of remisiones) {
      valor += r.total
      for (const [u, n] of Object.entries(r.cantidad)) cant[u] = (cant[u] ?? 0) + n
    }
    return { cant, valor }
  }, [remisiones])

  if (!abierta) return null
  const r = abierta
  const unidades = Object.keys(r.cantidad)

  return (
    <div className="rm-overlay" role="dialog" aria-modal="true" aria-label={`Remisión ${r.remision}`}
      onMouseDown={e => { if (e.target === e.currentTarget) alCerrar() }}>
      <button ref={cerrarRef} className="rm-cerrar" title="Cerrar (Esc)" aria-label="Cerrar" onClick={alCerrar}>✕</button>
      <div className="rm-workspace">
        <section className="rm-window rm-window-doc">
          <div className="rm-acciones">
            <button className="btn btn-chico" onClick={() => window.print()}>Imprimir / PDF</button>
          </div>
          <div className="rm-doc" id="documento-remision">
            <div className="hdr">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <div className="hdr-logo"><img src="/logo-azul-informe.png" alt="GRAVICON" /></div>
              <div className="hdr-info">
                <div className="co">GRAVICON S.A. - AGREGADOS {r.planta.toUpperCase()}</div>
                <div className="ref">Sucursal {SUCURSAL[r.planta] ?? '—'} · Fecha: {fechaNum(r.fecha)}</div>
                <div className="doc-title">Remisión de venta</div>
              </div>
              <div className="hdr-folio">
                <div className="folio-lbl">Remisión: <span className="folio-num">{r.remision}</span></div>
                <div className="folio-date">{fechaLarga(r.fecha)}</div>
              </div>
            </div>

            <table className="meta-container">
              <tbody>
                <tr>
                  <td className="meta-label">Cliente:</td><td className="meta-value important">{r.lineas[0]?.cliente || cliente}</td>
                  <td className="meta-label">Planta:</td><td className="meta-value">{r.planta}</td>
                </tr>
                <tr>
                  <td className="meta-label">Placa:</td><td className="meta-value important">{r.placa || '—'}</td>
                  <td className="meta-label">Fecha:</td><td className="meta-value">{fechaNum(r.fecha)}</td>
                </tr>
                <tr>
                  <td className="meta-label">Cantidad:</td><td className="meta-value sin-linea" colSpan={3}>{textoCantidad(r.cantidad)}</td>
                </tr>
              </tbody>
            </table>

            <div className="sec-bar">Detalle de material despachado
              <span className="sec-count">{r.lineas.length} {r.lineas.length === 1 ? 'línea' : 'líneas'}</span>
            </div>
            <div className="items-scroll">
              <table className="items-table">
                <thead>
                  <tr>
                    <th className="center">Cant.</th><th className="center">U. medida</th><th>Material</th>
                    <th className="c-fam">Familia</th><th className="r c-pu">Precio unit.</th><th className="r">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {r.lineas.map((l, i) => (
                    <tr key={i}>
                      <td className="center">{num(l.cantidad)}</td>
                      <td className="center">{l.unidad || (l.familia === 'Fletes' ? 'servicio' : '—')}</td>
                      <td className="strong"><span className="punto" style={{ background: colorDe(l.material) }} />{nombreMaterial(l.material)}</td>
                      <td className="c-fam">{l.familia}</td>
                      <td className="r c-pu">{pesos(l.precio)}</td>
                      <td className="r">{pesos(l.total)}</td>
                    </tr>
                  ))}
                  <tr className="fila-total">
                    <td className="center">{unidades.length === 1 ? num(r.cantidad[unidades[0]]) : ''}</td>
                    <td className="center">{unidades.length === 1 ? unidades[0] : ''}</td>
                    <td>Total</td><td className="c-fam" /><td className="c-pu" />
                    <td className="r">{pesos(r.total)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="firma-container">
              <div className="firma-col">
                <div className="firma-linea" />
                <div className="firma-leyenda">Gravicon S.A. · Agregados {r.planta}</div>
                <div className="firma-sub">Sucursal {SUCURSAL[r.planta] ?? '—'} · Despachado por</div>
              </div>
              <div className="firma-space" />
              <div className="firma-col">
                <div className="firma-linea" />
                <div className="firma-leyenda">{r.lineas[0]?.cliente || cliente}</div>
                <div className="firma-sub">Vehículo {r.placa || '—'} · Recibido por</div>
              </div>
            </div>
            <p className="doc-nota">Consulta generada desde el portal de clientes. El documento oficial es la remisión emitida por Gravicon.</p>
          </div>
        </section>

        <section className="rm-window rm-window-side">
          <header className="rm-window-header">
            <h3>Remisiones del periodo</h3>
            <span className="rm-badge">{num(remisiones.length, 0)} documentos</span>
          </header>
          <div className="rm-side-tot">
            <div className="rm-side-fila">
              <div className="rm-side-celda"><span>Remisiones</span><strong>{num(remisiones.length, 0)}</strong></div>
              <div className="rm-side-celda"><span>Valor</span><strong>{pesos(tot.valor)}</strong></div>
            </div>
            <div className="rm-side-fila">
              <div className="rm-side-celda"><span>Toneladas</span><strong>{num(tot.cant.t ?? 0, 1)}<small> t</small></strong></div>
              <div className="rm-side-celda"><span>Metros cúbicos</span><strong>{num(tot.cant['m³'] ?? 0, 1)}<small> m³</small></strong></div>
              {tot.cant[''] > 0 && <div className="rm-side-celda" title="Productos que Novasoft registra sin unidad"><span>Sin unidad</span><strong>{num(tot.cant[''], 1)}</strong></div>}
            </div>
          </div>
          <div className="rm-window-body" ref={listaRef}>
            <div className="crono-list">
              {remisiones.map(h => (
                <button key={`${h.planta}${h.remision}`} className={`crono-item ${h.remision === r.remision && h.planta === r.planta ? 'activo' : ''}`} onClick={() => alAbrir(h)}>
                  <span className="crono-dot" style={{ background: colorDe((h.lineas.find(esMaterial) ?? h.lineas[0]).material) }} />
                  <div className="crono-content">
                    <div className="crono-head">
                      <span className="crono-accion">{h.remision}</span>
                      <span className="crono-fecha">{fechaNum(h.fecha)}</span>
                    </div>
                    <div className="crono-detail">{h.materiales} · {h.planta}</div>
                    <div className="crono-user"><span>{textoCantidad(h.cantidad)} · {h.placa || 'sin placa'}</span><strong>{pesos(h.total)}</strong></div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
