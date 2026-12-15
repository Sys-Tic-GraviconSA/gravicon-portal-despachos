'use client'

import { useEffect, useMemo, useState } from 'react'
import { useDespachos } from './PortalShell'
import { INICIO_DATOS, claveMaterial, colorMaterial, esMaterial, esTraslado, hoyIso, nombreMaterial } from '@/lib/cliente/datos'

/** Lo que llega de /api/programacion (ver lib/server/programacion.ts) */
export interface Programado {
  fecha: string
  material: string
  clave: string
  unidad: string
  cantidad: number
  planta: string
  transporte: string
  estado: string
}

/** Comparación de un día, un material y una planta */
export interface FilaProg {
  fecha: string
  material: string
  clave: string
  planta: string
  programado: number
  despachado: number
}

export function estadoFila(f: FilaProg, hoy: string) {
  if (!f.programado) return { t: 'Sin programar', c: 'var(--text-tertiary)' }
  if (f.despachado >= f.programado) return { t: 'Cumplido', c: 'var(--success)' }
  if (f.despachado > 0) return { t: 'Parcial', c: 'var(--warning)' }
  return f.fecha < hoy ? { t: 'No despachado', c: 'var(--danger)' } : { t: 'Pendiente', c: 'var(--text-secondary)' }
}

/**
 * Programación de agregados de la cuenta (Zoho Creator) frente a lo despachado, con los mismos filtros del portal
 * (periodo, planta, material, unidad). La usan Gráficas y Detalle.
 */
export function useProgramacion({ todoElHistorial = false } = {}) {
  const { datos, cliente, colores, colorDe, desde: desdeFiltro, hasta, selPlantas, selMateriales, U } = useDespachos()
  // todoElHistorial: desde el inicio de los datos, sin importar el periodo elegido (tabla «Cantidad por mes»)
  const desde = !todoElHistorial && desdeFiltro > INICIO_DATOS ? desdeFiltro : INICIO_DATOS
  const hoy = hoyIso()

  // Se pide desde el inicio del periodo y sin límite final: lo que pasa de hoy son los próximos servicios
  const [prog, setProg] = useState<Programado[]>([])
  const [asignada, setAsignada] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    const ctrl = new AbortController()
    fetch(`/api/programacion?${new URLSearchParams({ desde, ...(cliente ? { cliente } : {}) })}`, { signal: ctrl.signal, cache: 'no-store' })
      .then(async r => {
        const c = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(c.error ?? 'No se pudo leer la programación')
        setProg(c.programado ?? [])
        setAsignada(c.asignada === true)
        setError('')
      })
      .catch(e => { if ((e as Error).name !== 'AbortError') setError((e as Error).message) })
      .finally(() => { if (!ctrl.signal.aborted) setCargando(false) })
    return () => ctrl.abort()
  }, [desde, cliente, datos]) // también se refresca cuando llegan despachos nuevos

  // Color de lo programado: el mismo del material despachado equivalente (misma clave); si nunca se ha despachado,
  // uno propio que no choca con los de los despachos
  const colorProg = useMemo(() => {
    const porClave = new Map<string, string>()
    for (const m of Object.keys(colores)) porClave.set(claveMaterial(m), colorDe(m))
    const sinDespacho = [...new Set(prog.map(p => p.clave))].filter(k => !porClave.has(k)).sort()
    sinDespacho.forEach((k, i) => porClave.set(k, colorMaterial(Object.keys(colores).length + i)))
    return (clave: string) => porClave.get(clave) ?? 'var(--p-86)'
  }, [prog, colores, colorDe])

  const clavesSel = useMemo(() => (selMateriales ? new Set(selMateriales.map(claveMaterial)) : null), [selMateriales])
  const pasa = (planta: string, clave: string) => (!selPlantas || selPlantas.includes(planta)) && (!clavesSel || clavesSel.has(clave))
  const progU = useMemo(() => prog.filter(p => p.unidad === U && pasa(p.planta, p.clave)), [prog, U, selPlantas, clavesSel]) // eslint-disable-line react-hooks/exhaustive-deps

  // Programado vs despachado del periodo (hasta hoy), por día, material y planta
  const fin = hasta < hoy ? hasta : hoy
  const filas = useMemo<FilaProg[]>(() => {
    const m = new Map<string, FilaProg>()
    const fila = (fecha: string, clave: string, nombre: string, planta: string) => {
      const k = `${fecha}|${clave}|${planta}`
      let f = m.get(k)
      if (!f) m.set(k, (f = { fecha, material: nombre, clave, planta, programado: 0, despachado: 0 }))
      return f
    }
    for (const p of progU) if (p.fecha >= desde && p.fecha <= fin) fila(p.fecha, p.clave, p.material, p.planta).programado += p.cantidad
    for (const d of datos) {
      const clave = claveMaterial(d.material)
      if (esTraslado(d) || !esMaterial(d) || d.unidad !== U || d.fecha < desde || d.fecha > fin || !pasa(d.planta, clave)) continue
      const f = fila(d.fecha, clave, nombreMaterial(d.material), d.planta)
      f.despachado += d.cantidad
    }
    return [...m.values()].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.programado - a.programado)
  }, [progU, datos, desde, fin, U, selPlantas, clavesSel]) // eslint-disable-line react-hooks/exhaustive-deps

  const proximos = useMemo(() => progU.filter(p => p.fecha > hoy).sort((a, b) => a.fecha.localeCompare(b.fecha)), [progU, hoy])

  const tot = useMemo(() => {
    let programado = 0, despachado = 0, cubierto = 0, pendiente = 0
    for (const f of filas) {
      programado += f.programado
      despachado += f.despachado
      if (f.programado > 0) {
        cubierto += Math.min(f.despachado, f.programado)
        pendiente += Math.max(0, f.programado - f.despachado)
      }
    }
    return { programado, despachado, pendiente, cumplimiento: programado ? cubierto / programado * 100 : 0 }
  }, [filas])

  return { asignada, cargando, error, filas, proximos, tot, colorProg, hoy, U, progU }
}
