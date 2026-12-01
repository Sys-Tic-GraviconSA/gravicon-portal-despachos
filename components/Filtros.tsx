'use client'

/**
 * Filtros con el mismo aspecto que Gravicon-Vision (FilterBar.vue y MultiSelect.vue):
 * píldoras «Filtro  valor ⌄» que abren un menú flotante.
 *  - FiltroFechas: atajos de periodo y Desde / Hasta.
 *  - FiltroLista: selección múltiple con casillas, «Todos» y contador x/y (buscador si hay muchas opciones).
 *  - FiltroCliente: un solo cliente o todos (solo el administrador).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { INICIO_DATOS } from '@/lib/cliente/datos'

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const fechaChip = (iso: string) => (iso ? `${MESES[+iso.slice(5, 7) - 1]} ${iso.slice(8, 10)}` : '')

/** Menú flotante bajo su botón: se cierra con clic afuera o Esc y se reubica al desplazar la página */
function usePopover() {
  const [abierto, setAbierto] = useState(false)
  const [pos, setPos] = useState({ top: 0, left: 0 })
  const boton = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  const ubicar = useCallback(() => {
    const r = boton.current?.getBoundingClientRect()
    if (r) setPos({ top: r.bottom + 6, left: Math.max(12, Math.min(r.left, window.innerWidth - 292)) })
  }, [])
  useLayoutEffect(() => { if (abierto) ubicar() }, [abierto, ubicar])
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => {
      const t = e.target as Node
      if (!boton.current?.contains(t) && !menu.current?.contains(t)) setAbierto(false)
    }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAbierto(false); boton.current?.focus() } }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', esc)
    window.addEventListener('scroll', ubicar, true)
    window.addEventListener('resize', ubicar)
    return () => {
      document.removeEventListener('mousedown', fuera)
      document.removeEventListener('keydown', esc)
      window.removeEventListener('scroll', ubicar, true)
      window.removeEventListener('resize', ubicar)
    }
  }, [abierto, ubicar])
  return { abierto, setAbierto, pos, boton, menu }
}

function Chevron({ abierto }: { abierto: boolean }) {
  return <svg className={`chevron ${abierto ? 'open' : ''}`} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
}

function Menu({ p, children, className = '' }: { p: ReturnType<typeof usePopover>; children: React.ReactNode; className?: string }) {
  if (!p.abierto) return null
  return createPortal(
    <div ref={p.menu} className={`dropdown-menu ${className}`} style={{ position: 'fixed', top: p.pos.top, left: p.pos.left, zIndex: 2000 }} role="dialog">
      {children}
    </div>,
    document.body,
  )
}

export function FiltroFechas({ desde, hasta, preset, presets, alElegirPreset, alCambiar }: {
  desde: string; hasta: string; preset: string
  presets: { id: string; t: string }[]
  alElegirPreset: (id: string) => void
  alCambiar: (desde: string, hasta: string) => void
}) {
  const p = usePopover()
  return (
    <div className="dropdown">
      <button ref={p.boton} type="button" className={`dropdown-toggle ${p.abierto ? 'active' : ''}`} aria-expanded={p.abierto} onClick={() => p.setAbierto(!p.abierto)}>
        <span>Fechas</span>
        <span className="badge badge-fechas">{preset === 'todo' ? 'Todo' : desde === hasta ? fechaChip(desde) : `${fechaChip(desde)} → ${fechaChip(hasta)}`}</span>
        <Chevron abierto={p.abierto} />
      </button>
      <Menu p={p} className="fb-menu">
        <div className="date-presets">
          {presets.map(x => (
            <button key={x.id} type="button" className={`preset-btn ${preset === x.id ? 'active' : ''}`} onClick={() => { alElegirPreset(x.id); p.setAbierto(false) }}>{x.t}</button>
          ))}
        </div>
        <div className="date-campos">
          <label className="date-row"><span className="date-label">Desde</span>
            <input type="date" className="search-input" value={desde} min={INICIO_DATOS} max={hasta} onChange={e => e.target.value && alCambiar(e.target.value, hasta)} />
          </label>
          <label className="date-row"><span className="date-label">Hasta</span>
            <input type="date" className="search-input" value={hasta} min={desde} onChange={e => e.target.value && alCambiar(desde, e.target.value)} />
          </label>
        </div>
      </Menu>
    </div>
  )
}

/** `sel` null = todas las opciones */
export function FiltroLista({ etiqueta, opciones, sel, alCambiar, nombre = x => x }: {
  etiqueta: string; opciones: string[]; sel: string[] | null
  alCambiar: (sel: string[] | null) => void
  nombre?: (x: string) => string
}) {
  const p = usePopover()
  const [busca, setBusca] = useState('')
  useEffect(() => { if (!p.abierto) setBusca('') }, [p.abierto])
  const marcadas = new Set(sel ?? opciones)
  const n = opciones.filter(o => marcadas.has(o)).length
  const visibles = busca ? opciones.filter(o => nombre(o).toLowerCase().includes(busca.toLowerCase())) : opciones
  const fijar = (s: Set<string>) => alCambiar(opciones.every(o => s.has(o)) ? null : opciones.filter(o => s.has(o)))
  const alternar = (o: string) => { const s = new Set(marcadas); if (s.has(o)) s.delete(o); else s.add(o); fijar(s) }

  return (
    <div className="dropdown">
      <button ref={p.boton} type="button" className={`dropdown-toggle ${p.abierto ? 'active' : ''}`} aria-expanded={p.abierto} onClick={() => p.setAbierto(!p.abierto)}>
        <span>{etiqueta}</span>
        <span className="badge">{n}/{opciones.length}</span>
        <Chevron abierto={p.abierto} />
      </button>
      <Menu p={p}>
        {opciones.length > 8 && (
          <div className="dropdown-search">
            <input type="search" autoFocus value={busca} placeholder={`Buscar ${etiqueta.toLowerCase()}…`} onChange={e => setBusca(e.target.value)} />
          </div>
        )}
        {!busca && (
          <label className="dropdown-all">
            <input type="checkbox" checked={n === opciones.length} ref={el => { if (el) el.indeterminate = n > 0 && n < opciones.length }}
              onChange={() => alCambiar(n === opciones.length ? [] : null)} />
            <span>Todos</span>
          </label>
        )}
        <div className="dropdown-list">
          {visibles.map(o => (
            <label key={o} className="dropdown-item">
              <input type="checkbox" checked={marcadas.has(o)} onChange={() => alternar(o)} />
              <span>{nombre(o)}</span>
            </label>
          ))}
          {!visibles.length && <div className="dropdown-empty">Sin resultados</div>}
        </div>
      </Menu>
    </div>
  )
}

/** Selección de un solo cliente (solo el administrador): «Todos los clientes» o uno, con buscador por nombre o NIT. */
export function FiltroCliente({ clientes, sel, alCambiar }: {
  clientes: { nit: string; nombre: string }[]; sel: string; alCambiar: (nit: string) => void
}) {
  const p = usePopover()
  const [busca, setBusca] = useState('')
  useEffect(() => { if (!p.abierto) setBusca('') }, [p.abierto])
  const q = busca.trim().toLowerCase()
  const visibles = q ? clientes.filter(c => c.nombre.toLowerCase().includes(q) || c.nit.includes(q)) : clientes
  const actual = clientes.find(c => c.nit === sel)
  const elegir = (nit: string) => { alCambiar(nit); p.setAbierto(false) }

  return (
    <div className="dropdown">
      <button ref={p.boton} type="button" className={`dropdown-toggle ${p.abierto ? 'active' : ''}`} aria-expanded={p.abierto} onClick={() => p.setAbierto(!p.abierto)}>
        <span>Cliente</span>
        <span className="badge badge-cliente" title={actual?.nombre}>{actual ? actual.nombre : 'Todos'}</span>
        <Chevron abierto={p.abierto} />
      </button>
      <Menu p={p} className="menu-cliente">
        <div className="dropdown-search">
          <input type="search" autoFocus value={busca} placeholder="Buscar cliente o NIT…" onChange={e => setBusca(e.target.value)} />
        </div>
        {!q && (
          <button type="button" className={`dropdown-all opcion-cliente ${!sel ? 'elegida' : ''}`} onClick={() => elegir('')}>
            Todos los clientes
          </button>
        )}
        <div className="dropdown-list">
          {visibles.map(c => (
            <button key={c.nit} type="button" className={`dropdown-item opcion-cliente ${c.nit === sel ? 'elegida' : ''}`} onClick={() => elegir(c.nit)}>
              <span>{c.nombre}</span>
              <small>{c.nit}</small>
            </button>
          ))}
          {!visibles.length && <div className="dropdown-empty">Sin resultados</div>}
        </div>
      </Menu>
    </div>
  )
}
