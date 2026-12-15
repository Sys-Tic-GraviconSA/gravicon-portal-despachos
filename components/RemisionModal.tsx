'use client'

import { useDespachos } from './PortalShell'
import { useEffect, useMemo, useRef } from 'react'
import {
  SUCURSAL, esMaterial, esTraslado, fechaLarga, fechaNum, nombreMaterial, num, textoCantidad,
  type Remision,
} from '@/lib/cliente/datos'

/** Unidad de medida escrita completa en el documento: [singular, plural] */
const UNIDAD: Record<string, [string, string]> = { t: ['Tonelada', 'Toneladas'], 'm³': ['Metro cúbico', 'Metros cúbicos'] }

/**
 * Documento de una remisión (mismo diseño que la remisión de Gravicon-Vision): a la izquierda el documento con
 * encabezado, datos, tabla de material y quién despacha y recibe; a la derecha, las demás remisiones del periodo para saltar entre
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
    // Solo se mueve la lista: scrollIntoView también corría el documento en celular
    const lista = listaRef.current, item = lista?.querySelector('.crono-item.activo')
    if (!lista || !item) return
    const l = lista.getBoundingClientRect(), i = item.getBoundingClientRect()
    if (i.top < l.top) lista.scrollTop -= l.top - i.top
    else if (i.bottom > l.bottom) lista.scrollTop += i.bottom - l.bottom
  }, [abierta])

  // Totales del periodo en dos filas: remisiones; toneladas y metros cúbicos (cada unidad aparte, nunca se suman).
  // Lo que viene de Novasoft sin unidad solo sale si lo hay, también aparte.
  const tot = useMemo(() => {
    const cant: Record<string, number> = {}
    for (const r of remisiones) {
      for (const [u, n] of Object.entries(r.cantidad)) cant[u] = (cant[u] ?? 0) + n
    }
    return { cant }
  }, [remisiones])

  if (!abierta) return null
  const r = abierta
  const unidades = Object.keys(r.cantidad)
  const traslado = esTraslado(r.lineas[0])
  const recibe = traslado ? `Gravicon S.A. · ${r.lineas[0].destino}` : r.lineas[0]?.cliente || cliente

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
                <div className="doc-title">{traslado ? 'Traslado entre bodegas' : 'Remisión de venta'}</div>
              </div>
              <div className="hdr-folio">
                <div className="folio-lbl">Remisión: <span className="folio-num">{r.remision}</span></div>
                <div className="folio-date">{fechaLarga(r.fecha)}</div>
              </div>
            </div>

            <table className="meta-container">
              <tbody>
                <tr>
                  <td className="meta-label">{traslado ? 'Destino:' : 'Cliente:'}</td><td className="meta-value important">{recibe}</td>
                  <td className="meta-label">Planta:</td><td className="meta-value">{r.planta}</td>
                </tr>
                <tr>
                  <td className="meta-label">Placa:</td><td className="meta-value important">{r.placa || '—'}</td>
                  <td className="meta-label">Fecha:</td><td className="meta-value">{fechaNum(r.fecha)}</td>
                </tr>
                <tr>
                  <td className="meta-label">Cantidad:</td><td className="meta-value sin-linea" colSpan={3}>{Object.entries(r.cantidad).map(([u, n]) => `${num(n)} ${UNIDAD[u]?.[n === 1 ? 0 : 1] ?? ''}`.trim()).join(' · ') || '—'}</td>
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
                    <th className="c-fam">Familia</th><th>Material</th>
                    <th className="center">U. medida</th><th className="center">Cant.</th>
                  </tr>
                </thead>
                <tbody>
                  {r.lineas.map((l, i) => (
                    <tr key={i}>
                      <td className="c-fam">{l.familia}</td>
                      <td className="strong"><span className="punto" style={{ background: colorDe(l.material) }} />{nombreMaterial(l.material)}</td>
                      <td className="center">{UNIDAD[l.unidad]?.[0] ?? (l.familia === 'Fletes' ? 'servicio' : '—')}</td>
                      <td className="center">{num(l.cantidad)}</td>
                    </tr>
                  ))}
                  <tr className="fila-total">
                    <td className="c-fam" /><td>Total</td>
                    <td className="center">{unidades.length === 1 ? UNIDAD[unidades[0]]?.[0] ?? '' : ''}</td>
                    <td className="center">{unidades.length === 1 ? num(r.cantidad[unidades[0]]) : ''}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="firma-container">
              <div className="firma-col">
                <div className="firma-leyenda">Gravicon S.A. · Agregados {r.planta}</div>
                <div className="firma-sub">Sucursal {SUCURSAL[r.planta] ?? '—'} · Despachado por</div>
              </div>
              <div className="firma-space" />
              <div className="firma-col">
                <div className="firma-leyenda">{recibe}</div>
                <div className="firma-sub">Vehículo {r.placa || '—'} · Recibido por</div>
              </div>
            </div>
            <footer className="doc-pie">
              <p>Consulta generada desde el portal de clientes. El documento oficial es la remisión emitida por Gravicon.</p>
              <p><strong>Gravicon S.A.</strong> · Carrera 32 No. 38-70, oficina 12-02, Edificio Romarco, Villavicencio - Meta</p>
              <p>+57 318 280 1960 · contactenos@gravicon.com.co · gravicon.com.co</p>
            </footer>
          </div>
        </section>

        <section className="rm-window rm-window-side">
          <header className="rm-window-header">
            <h3>Remisiones del periodo</h3>
            <span className="rm-badge">{num(remisiones.length)} documentos</span>
          </header>
          <div className="rm-side-tot">
            <div className="rm-side-fila">
              <div className="rm-side-celda"><span>Remisiones</span><strong>{num(remisiones.length)}</strong></div>
            </div>
            <div className="rm-side-fila">
              <div className="rm-side-celda"><span>Toneladas</span><strong>{num(tot.cant.t ?? 0)}<small> t</small></strong></div>
              <div className="rm-side-celda"><span>Metros cúbicos</span><strong>{num(tot.cant['m³'] ?? 0)}<small> m³</small></strong></div>
              {tot.cant[''] > 0 && <div className="rm-side-celda" title="Productos que Novasoft registra sin unidad"><span>Sin unidad</span><strong>{num(tot.cant[''])}</strong></div>}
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
                    <div className="crono-detail">{h.materiales} · {h.planta}{esTraslado(h.lineas[0]) && ` → ${h.lineas[0].destino}`}</div>
                    <div className="crono-user"><span>{textoCantidad(h.cantidad)} · {h.placa || 'sin placa'}</span>{esTraslado(h.lineas[0]) && <strong>Traslado</strong>}</div>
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
