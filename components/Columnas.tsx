'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

// Elegir y ordenar columnas, como en Gravicon-Vision (DataTable.vue): un solo menú decide qué se ve en la
// tabla y qué se descarga, y en qué orden. La elección se recuerda en este navegador.

export interface DefColumna {
  id: string
  nombre: string
  /** Marcada la primera vez (por defecto, sí) */
  porDefecto?: boolean
  /** Solo va en el Excel: la tabla no tiene ese dato (p. ej. muestra una fila por remisión, el Excel una por línea) */
  soloExcel?: boolean
}

interface Pref { orden: string[]; ocultas: string[] }

function leer(clave: string): Pref | null {
  try {
    const p = JSON.parse(localStorage.getItem(clave) ?? 'null')
    return p && Array.isArray(p.orden) && Array.isArray(p.ocultas) ? p : null
  } catch {
    return null
  }
}

/** Columnas elegidas (en su orden) para una tabla. `clave`: dónde se recuerda la elección en este navegador. */
export function useColumnas<C extends DefColumna>(clave: string, defs: C[]) {
  const ids = useMemo(() => defs.map(d => d.id), [defs])
  const porDefecto = useMemo(() => new Set(defs.filter(d => d.porDefecto !== false).map(d => d.id)), [defs])
  const [orden, setOrden] = useState<string[]>(ids)
  const [visibles, setVisibles] = useState<Set<string>>(porDefecto)
  const [cargado, setCargado] = useState(false)

  // Lo guardado se lee después de montar (el servidor no tiene localStorage). Las columnas nuevas van al final.
  useEffect(() => {
    const p = leer(clave)
    if (p) {
      const conocidas = new Set(p.orden), ocultas = new Set(p.ocultas)
      setOrden([...p.orden.filter(id => ids.includes(id)), ...ids.filter(id => !conocidas.has(id))])
      setVisibles(new Set(ids.filter(id => (conocidas.has(id) ? !ocultas.has(id) : porDefecto.has(id)))))
    }
    setCargado(true)
  }, [clave, ids, porDefecto])

  useEffect(() => {
    if (!cargado) return
    try { localStorage.setItem(clave, JSON.stringify({ orden, ocultas: orden.filter(id => !visibles.has(id)) })) } catch { /* sin almacenamiento: solo esta visita */ }
  }, [clave, orden, visibles, cargado])

  const porId = useMemo(() => new Map(defs.map(d => [d.id, d])), [defs])
  const ordenadas = useMemo(() => orden.map(id => porId.get(id)).filter((d): d is C => !!d), [orden, porId])
  const elegidas = useMemo(() => ordenadas.filter(d => visibles.has(d.id)), [ordenadas, visibles])

  const alternar = useCallback((id: string) => setVisibles(v => {
    const s = new Set(v)
    if (s.has(id)) { if (s.size > 1) s.delete(id) } else s.add(id) // siempre queda al menos una
    return s
  }), [])
  const mover = useCallback((id: string, paso: number) => setOrden(o => {
    const i = o.indexOf(id), j = i + paso
    if (i < 0 || j < 0 || j >= o.length) return o
    const n = [...o]; [n[i], n[j]] = [n[j], n[i]]
    return n
  }), [])
  const moverA = useCallback((id: string, destino: string) => setOrden(o => {
    if (id === destino) return o
    const desdeArriba = o.indexOf(id) < o.indexOf(destino)
    const n = o.filter(x => x !== id)
    n.splice(n.indexOf(destino) + (desdeArriba ? 1 : 0), 0, id)
    return n
  }), [])
  const todas = useCallback(() => setVisibles(new Set(ids)), [ids])
  const restablecer = useCallback(() => {
    setOrden(ids)
    setVisibles(porDefecto)
    try { localStorage.removeItem(clave) } catch { /* nada que borrar */ }
  }, [clave, ids, porDefecto])

  return { ordenadas, elegidas, visibles, alternar, mover, moverA, todas, restablecer }
}

type Estado = ReturnType<typeof useColumnas<DefColumna>>

/** Botón «Columnas n/m» con el menú para marcar y ordenar (arrastrando o con las flechas). */
export function SelectorColumnas({ col }: { col: Estado }) {
  const [abierto, setAbierto] = useState(false)
  const [arrastrada, setArrastrada] = useState<string | null>(null)
  const [encima, setEncima] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setAbierto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc) }
  }, [abierto])

  const hayExcel = col.ordenadas.some(d => d.soloExcel)
  return (
    <div className="col-select" ref={ref}>
      <button type="button" className="action-btn" aria-expanded={abierto} onClick={() => setAbierto(a => !a)} title="Elegir y ordenar las columnas que se ven y se descargan">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 21v-7" /><path d="M4 10V3" /><path d="M12 21v-9" /><path d="M12 8V3" /><path d="M20 21v-5" /><path d="M20 12V3" /><path d="M1 14h6" /><path d="M9 8h6" /><path d="M17 16h6" /></svg>
        Columnas <span className="col-count">{col.elegidas.length}/{col.ordenadas.length}</span>
      </button>
      {abierto && (
        <div className="col-menu" role="dialog" aria-label="Columnas">
          <p className="col-menu-nota">
            Las marcadas se ven y se descargan en este orden. Arrastre o use las flechas para ordenarlas.
            {hayExcel && <> Las que dicen <b>Excel</b> solo van en la descarga (la tabla muestra una fila por remisión).</>}
          </p>
          {col.ordenadas.map((d, i) => (
            <div key={d.id} className={`col-item${arrastrada === d.id ? ' arrastrando' : ''}${encima === d.id && arrastrada !== d.id ? ' destino' : ''}`}
              draggable onDragStart={e => { setArrastrada(d.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', d.id) }}
              onDragOver={e => { e.preventDefault(); setEncima(d.id) }}
              onDragLeave={() => setEncima(x => (x === d.id ? null : x))}
              onDrop={e => { e.preventDefault(); if (arrastrada) col.moverA(arrastrada, d.id); setArrastrada(null); setEncima(null) }}
              onDragEnd={() => { setArrastrada(null); setEncima(null) }}>
              <span className="col-handle" aria-hidden="true">⋮⋮</span>
              <label className="col-check">
                <input type="checkbox" checked={col.visibles.has(d.id)} onChange={() => col.alternar(d.id)}
                  disabled={col.visibles.has(d.id) && col.elegidas.length === 1} />
                <span>{d.nombre}</span>
                {d.soloExcel && <em className="col-excel">Excel</em>}
              </label>
              <button type="button" className="col-move" disabled={i === 0} title="Subir" aria-label={`Subir ${d.nombre}`} onClick={() => col.mover(d.id, -1)}>↑</button>
              <button type="button" className="col-move" disabled={i === col.ordenadas.length - 1} title="Bajar" aria-label={`Bajar ${d.nombre}`} onClick={() => col.mover(d.id, 1)}>↓</button>
            </div>
          ))}
          <div className="col-menu-acciones">
            <button type="button" className="col-menu-reset" onClick={col.todas}>Marcar todas</button>
            <button type="button" className="col-menu-reset" onClick={col.restablecer}>Restablecer</button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Descarga un CSV (se abre en Excel): separador «;», BOM para las tildes y celdas ya protegidas por quien llama. */
export function bajarCsv(lineas: (string | number)[][], nombre: string, celda: (v: string | number) => string) {
  const blob = new Blob(['﻿' + lineas.map(l => l.map(celda).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nombre
  a.click()
  URL.revokeObjectURL(a.href)
}
