'use client'

import { useEffect, useMemo, useState } from 'react'
import Grafica, { type Opciones } from './Grafica'
import { useDespachos } from './PortalShell'
import { useTema } from './Tema'
import { useProgramacion } from './useProgramacion'
import {
  COLOR_FAMILIA, COLOR_PLANTA, agruparRemisiones, claveMaterial, colorMaterial, escHtml, mesesEntre, mesCorto, diasEntre, esDiaHabil, esMaterial, fechaCorta, fechaNum, hoyIso, nombreMaterial, num,
  textoCantidad, esTraslado, exacto, pct, type Despacho, type Familia,
} from '@/lib/cliente/datos'

/** Tarjeta de cifra con el mismo diseño que KpiCard de Gravicon-Vision */
function Kpi({ label, color, icono, children, detalle, onClick }: {
  label: string; color: string; icono: React.ReactNode; children: React.ReactNode; detalle?: React.ReactNode; onClick?: () => void
}) {
  return (
    <div className={`kpi-card ${onClick ? 'clickable' : ''}`} style={{ '--acc': color } as React.CSSProperties} onClick={onClick}
      role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined}>
      <div className="kpi-icon">{icono}</div>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{children}</span>
      {detalle && <div className="kpi-detail">{detalle}</div>}
    </div>
  )
}

/** Fila de detalle de una tarjeta (punto de color, nombre y cifra), como kpi-detail-row de Gravicon-Vision */
function Fila({ color, txt, val }: { color: string; txt: string; val: string }) {
  return <div className="kpi-detail-row"><span className="kpi-dot" style={{ background: color }} /><span className="kpi-fila-txt">{txt}</span><strong>{val}</strong></div>
}

function Tarjeta({ titulo, desc, toolbar, children, className = '' }: { titulo: string; desc?: string; toolbar?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`chart-card ${className}`}>
      <div className="chart-header">
        <div className="chart-header-text">
          <h3 className="chart-title">{titulo}</h3>
          {desc && <p className="chart-desc">{desc}</p>}
        </div>
        {toolbar}
      </div>
      <div className="chart-body">{children}</div>
    </section>
  )
}

const I = {
  camion: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 3h15v13H1z" /><path d="M16 8h4l3 3v5h-7V8z" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" /></svg>,
  peso: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 20h20" /><path d="M3.5 20c1.3-5.4 4.6-9.5 8.5-9.5s7.2 4.1 8.5 9.5" /></svg>,
  plata: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>,
  etiqueta: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" /></svg>,
  reloj: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>,
}

export default function TabGraficas() {
  const [desglose, setDesglose] = useState(false)
  const { datos, cliente, colores, pasaFiltros, filtrados, remisiones, cargando, desde: desdeFiltro, hasta, dia, setDia, material, setMaterial, planta, setPlanta, U, abrir } = useDespachos()
  // Con «Todo» el periodo empieza en el primer despacho real (los datos vienen del más reciente al más antiguo)
  const primerDia = datos.length ? datos[datos.length - 1].fecha : hasta
  const desde = desdeFiltro > primerDia ? desdeFiltro : primerDia
  const { tema } = useTema()
  const oscuro = tema === 'oscuro'
  // Ejes, rejilla y tooltips neutros; familias y materiales usan los colores de Gravicon-Vision (lib/cliente/datos.ts)
  const col = oscuro
    ? { texto: '#94a3b8', linea: 'rgba(255,255,255,0.1)', tip: '#1c1c1e', borde: 'rgba(255,255,255,0.12)', fuerte: '#cbd5e1', lineaViajes: '#cbd5e1', azul: '#0A6CF1', pill: { fontSize: 11, fontWeight: 600, color: '#e2e8f0', backgroundColor: 'rgba(28,28,30,.88)', padding: [2, 6], borderRadius: 4 }, lineaV: '#cbd5e1', brillo: 'rgba(203,213,225,0.5)', guia: 'rgba(255,255,255,0.05)' }
    : { texto: '#64748b', linea: '#e2e8f0', tip: '#ffffff', borde: 'rgba(0,0,0,0.08)', fuerte: '#15223c', lineaViajes: '#15223c', azul: '#0A6CF1', pill: { fontSize: 11, fontWeight: 600, color: '#334155', backgroundColor: 'rgba(255,255,255,.92)', padding: [2, 6], borderRadius: 4 }, lineaV: '#15223c', brillo: 'rgba(21,34,60,0.4)', guia: 'rgba(0,0,0,0.04)' }
  const tip = { backgroundColor: col.tip, borderColor: col.borde, textStyle: { color: col.fuerte, fontSize: 12 } }

  // Los KPI usan la unidad elegida arriba (t o m³): solo material en esa unidad, sin fletes, nunca mezclando unidades
  const k = useMemo(() => {
    const enU = filtrados.filter(d => esMaterial(d) && d.unidad === U)
    const remU = agruparRemisiones(enU)
    const cant: Record<string, number> = enU.length ? { [U]: enU.reduce((a, d) => a + d.cantidad, 0) } : {}
    const hoy = hoyIso()
    const remHoy = remU.filter(r => r.fecha === hoy)
    const cantHoy: Record<string, number> = {}
    for (const r of remHoy) if (r.cantidad[U]) cantHoy[U] = (cantHoy[U] ?? 0) + r.cantidad[U]
    const porFecha = new Map<string, number>()
    for (const r of remU) porFecha.set(r.fecha, (porFecha.get(r.fecha) ?? 0) + 1)
    const diasCon = porFecha.size
    const pico = [...porFecha.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]
    // Días hábiles = lunes a sábado sin festivos (no se cuenta el futuro de un periodo que aún no termina)
    const hoyIso_ = hoy
    const delPeriodo = diasEntre(desde, hasta < hoyIso_ ? hasta : hoyIso_)
    const habiles = delPeriodo.filter(esDiaHabil)
    const habilesCon = habiles.filter(f => porFecha.has(f)).length
    const noHabilesCon = [...porFecha.keys()].filter(f => !esDiaHabil(f))
    // Desglose por material (viajes y cantidad), como el detalle de las tarjetas de Vision
    // Cada material en su propia unidad (t o m³): las cantidades de unidades distintas nunca se suman
    const porMat = new Map<string, { m: string; unidad: string; familia: Familia; viajes: Set<string>; cant: number; viajesHoy: Set<string>; cantHoy: number }>()
    for (const d of enU) {
      const clave = `${d.material}|${d.unidad}`
      const x = porMat.get(clave) ?? { m: d.material, unidad: d.unidad, familia: d.familia, viajes: new Set<string>(), cant: 0, viajesHoy: new Set<string>(), cantHoy: 0 }
      x.viajes.add(d.planta + d.remision)
      x.cant += d.cantidad
      if (d.fecha === hoy) { x.viajesHoy.add(d.planta + d.remision); x.cantHoy += d.cantidad }
      porMat.set(clave, x)
    }
    const mats = [...porMat.values()].map(x => ({ m: x.m, u: x.unidad, familia: x.familia, viajes: x.viajes.size, cant: x.cant, viajesHoy: x.viajesHoy.size, cantHoy: x.cantHoy }))
    return { cant, viajes: remU.length, remHoy: remHoy.length, cantHoy, diasCon, pico, habiles: habiles.length, habilesCon, noHabilesCon, mats }
  }, [filtrados, U, desde, hasta])

  const dias = useMemo(() => (dia ? [dia] : diasEntre(desde, hasta)), [dia, desde, hasta])

  // Color fijo por material (número asignado por el servidor): no cambia con fechas, plantas ni otros filtros.
  // El orden del mapa (de más a menos cantidad del periodo) solo define el orden de apilado de las barras.
  const colorMat = useMemo(() => {
    const cant = new Map<string, number>()
    for (const d of datos) cant.set(d.material, (cant.get(d.material) ?? 0) + d.cantidad)
    const orden = [...cant.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([m]) => m)
    return new Map(orden.map(m => [m, colorMaterial(colores[m] ?? 0)]))
  }, [datos, colores])
  const opcDias = useMemo<Opciones>(() => {
    // Una barra apilada por material, con el mismo color que en la torta (orden: el de colorMat, de más a menos cantidad)
    const mats = [...colorMat.keys()].filter(m => filtrados.some(d => d.material === m && esMaterial(d) && d.unidad === U))
    const viajes = dias.map(x => new Set(filtrados.filter(d => d.fecha === x).map(d => d.planta + d.remision)).size)
    return {
      grid: { left: 8, right: 8, top: 36, bottom: 4, containLabel: true },
      // Tooltip con el mismo formato de ECharts de antes (marcador, nombre y cifra en negrilla a la derecha), más el total del día
      tooltip: { trigger: 'axis', ...tip, formatter: (ps: { seriesName: string; seriesType: string; value: number; marker: string; axisValue: string }[]) => {
        const esc = escHtml
        const fila = (marca: string, nombre: string, valor: string) => `<div style="margin:10px 0 0;line-height:1">${marca}`
          + `<span style="margin-left:2px">${nombre}</span><span style="float:right;margin-left:20px;font-weight:900">${valor}</span><div style="clear:both"></div></div>`
        const total = ps.filter(p => p.seriesType === 'bar').reduce((a, p) => a + (p.value || 0), 0)
        return `<div style="line-height:1">${esc(ps[0]?.axisValue ?? '')}</div>`
          + ps.filter(p => p.value).map(p => fila(p.marker, esc(p.seriesName), num(p.value))).join('') // sin los que están en 0
          + fila('', '<b>Total</b>', `${num(total)} ${U}`)
      } },
      legend: { type: 'scroll', top: 4, left: 4, right: 4, itemGap: 18, icon: 'circle', itemWidth: 10, itemHeight: 10, textStyle: { color: col.texto, fontSize: 11, fontWeight: 600 } },
      xAxis: { type: 'category', data: dias.map(fechaCorta), axisLabel: { color: col.texto, fontSize: 11, fontWeight: 600, margin: 12 }, axisLine: { lineStyle: { color: col.linea } }, axisTick: { show: false } },
      // Ejes sin números (los valores van en rótulos sobre las marcas) y guías punteadas suaves
      yAxis: [
        { type: 'value', axisLabel: { show: false }, axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: true, lineStyle: { color: col.guia, type: 'dashed' } }, max: (v: { max: number }) => Math.ceil((v.max || 1) * 1.2) },
        { type: 'value', minInterval: 1, axisLabel: { show: false }, axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false }, max: (v: { max: number }) => Math.ceil((v.max || 1) * 1.25) },
      ],
      series: [
        ...mats.map(m => ({
          name: nombreMaterial(m), type: 'bar', stack: 'c', barMaxWidth: 34,
          itemStyle: { color: colorMat.get(m), borderRadius: [4, 4, 0, 0] },
          emphasis: { focus: 'series', itemStyle: { shadowBlur: 10, shadowColor: 'rgba(0, 0, 0, 0.25)' } },
          data: dias.map(x => exacto(filtrados.filter(d => d.fecha === x && d.material === m && d.unidad === U).reduce((a, d) => a + d.cantidad, 0))),
        })),
        { name: 'Viajes', type: 'line', yAxisIndex: 1, smooth: 0.35, symbol: 'circle', symbolSize: 8, showSymbol: true, data: viajes,
          emphasis: { scale: 1.4, focus: 'series', itemStyle: { shadowBlur: 12, shadowColor: col.brillo } },
          itemStyle: { color: col.lineaV }, lineStyle: { width: 2.5, color: col.lineaV },
          label: { ...col.pill, show: true, position: 'top', distance: 8, formatter: (p: { value: number }) => (p.value ? String(p.value) : '') }, labelLayout: { hideOverlap: true } },
      ],
    }
  }, [filtrados, dias, U, oscuro, colorMat]) // eslint-disable-line react-hooks/exhaustive-deps

  const porMaterial = useMemo(() => {
    const m = new Map<string, { familia: Familia; cant: number; viajes: Set<string> }>()
    // Solo la unidad elegida arriba: en m³, solo lo despachado en m³ (cantidad y viajes); igual en t
    for (const d of filtrados) {
      if (!esMaterial(d) || d.unidad !== U) continue
      const x = m.get(d.material) ?? { familia: d.familia, cant: 0, viajes: new Set<string>() }
      x.cant += d.cantidad
      x.viajes.add(d.planta + d.remision)
      m.set(d.material, x)
    }
    const totalCant = [...m.values()].reduce((a, x) => a + x.cant, 0)
    return [...m.entries()].map(([mat, x]) => ({ material: mat, familia: x.familia, cant: x.cant, viajes: x.viajes.size, part: totalCant ? x.cant / totalCant * 100 : 0 }))
      .sort((a, b) => b.cant - a.cant || b.viajes - a.viajes)
  }, [filtrados, U])

  const cMat = (m: string, f: Familia) => colorMat.get(m) ?? (m in colores ? colorMaterial(colores[m]) : COLOR_FAMILIA[f])

  const opcMaterial = useMemo<Opciones>(() => {
    const filas = porMaterial.filter(x => x.cant > 0)
    const total = filas.reduce((a, x) => a + x.cant, 0)
    return {
      tooltip: { trigger: 'item', ...tip, formatter: (p: { name: string; value: number; percent: number }) => `${escHtml(nombreMaterial(p.name))}<br/><b>${num(p.value)} ${U}</b> · ${pct(total ? p.value / total * 100 : 0)}` },
      series: [{
        type: 'pie', radius: ['58%', '84%'], center: ['50%', '50%'], itemStyle: { borderRadius: 6, borderColor: col.tip, borderWidth: 2 },
        label: { show: true, position: 'center', formatter: () => `{a|${num(total)}}\n{b|${U} despachadas}`, rich: { a: { fontSize: 24, fontWeight: 700, color: col.fuerte }, b: { fontSize: 12, color: col.texto, padding: [4, 0, 0, 0] } } },
        emphasis: { scale: true, scaleSize: 4 },
        data: filas.map(x => ({ name: x.material, value: exacto(x.cant), itemStyle: { color: cMat(x.material, x.familia) } })),
      }],
    }
  }, [porMaterial, U, oscuro, colorMat]) // eslint-disable-line react-hooks/exhaustive-deps

  // Tabla material × mes: todo el historial del cliente, sin importar el periodo elegido arriba.
  // Se pide aparte (sin fechas) y se vuelve a pedir cada vez que llegan datos nuevos del periodo.
  const [historial, setHistorial] = useState<Despacho[]>([])
  useEffect(() => {
    const ctrl = new AbortController()
    fetch(`/api/despachos${cliente ? `?${new URLSearchParams({ cliente })}` : ''}`, { signal: ctrl.signal, cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(c => { if (c?.despachos) setHistorial(c.despachos) })
      .catch(() => { /* sin conexión: queda la última tabla */ })
    return () => ctrl.abort()
  }, [datos, cliente])
  // Programado de todo el historial, para comparar mes a mes con lo despachado
  const pgHist = useProgramacion({ todoElHistorial: true })
  const porMes = useMemo(() => {
    type FilaMes = { clave: string; nombre: string; material: string; familia: Familia; desp: Map<string, number>; prog: Map<string, number>; totDesp: number; totProg: number }
    const filas = new Map<string, FilaMes>()
    const fila = (clave: string, nombre: string, familia: Familia) => {
      let f = filas.get(clave)
      if (!f) filas.set(clave, (f = { clave, nombre, material: '', familia, desp: new Map(), prog: new Map(), totDesp: 0, totProg: 0 }))
      return f
    }
    const totDesp = new Map<string, number>(), totProg = new Map<string, number>()
    let primero = '', ultimo = hoyIso().slice(0, 7)
    const suma = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v)
    for (const d of historial) {
      if (!esMaterial(d) || d.unidad !== U || !pasaFiltros(d)) continue
      const k = d.fecha.slice(0, 7)
      if (!primero || k < primero) primero = k
      const f = fila(claveMaterial(d.material), nombreMaterial(d.material), d.familia)
      f.material = d.material
      f.nombre = nombreMaterial(d.material)
      suma(f.desp, k, d.cantidad); f.totDesp += d.cantidad; suma(totDesp, k, d.cantidad)
    }
    for (const p of pgHist.progU) {
      const k = p.fecha.slice(0, 7)
      if (!primero || k < primero) primero = k
      if (k > ultimo) ultimo = k // meses futuros con programación
      const f = fila(p.clave, p.material, 'Grava')
      suma(f.prog, k, p.cantidad); f.totProg += p.cantidad; suma(totProg, k, p.cantidad)
    }
    // Del primer mes con datos hasta el mes actual (o el último programado), en orden: nov, dic, ene…
    const meses = primero ? mesesEntre(`${primero}-01`, `${ultimo}-01`) : []
    const lista = [...filas.values()].sort((a, b) => (b.totDesp + b.totProg) - (a.totDesp + a.totProg))
    return {
      meses, lista, totDesp, totProg, conProg: pgHist.asignada,
      totalDesp: lista.reduce((a, x) => a + x.totDesp, 0), totalProg: lista.reduce((a, x) => a + x.totProg, 0),
    }
  }, [historial, pasaFiltros, U, pgHist.progU, pgHist.asignada])

  // Solo la unidad elegida: cantidad y viajes de lo despachado en esa unidad; la planta que no despacha en ella no sale
  const porPlanta = useMemo(() => {
    const enU = filtrados.filter(d => esMaterial(d) && d.unidad === U)
    const ps = [...new Set(enU.map(d => d.planta))]
    return ps.map(p => ({
      p, cant: enU.filter(d => d.planta === p).reduce((a, d) => a + d.cantidad, 0),
      viajes: new Set(enU.filter(d => d.planta === p).map(d => d.remision)).size,
    })).sort((a, b) => b.cant - a.cant || b.viajes - a.viajes)
  }, [filtrados, U])

  const opcValorDia = useMemo<Opciones>(() => {
    let acum = 0
    const porDia = dias.map(x => filtrados.filter(d => d.fecha === x && esMaterial(d) && d.unidad === U).reduce((a, d) => a + d.cantidad, 0))
    return {
      grid: { left: 8, right: 16, top: 28, bottom: 4, containLabel: true },
      tooltip: { trigger: 'axis', ...tip, valueFormatter: (v: number) => `${num(v)} ${U}` },
      xAxis: { type: 'category', data: dias.map(fechaCorta), axisLabel: { color: col.texto, fontSize: 11, fontWeight: 600, margin: 12 }, axisLine: { lineStyle: { color: col.linea } }, axisTick: { show: false } },
      yAxis: { type: 'value', axisLabel: { show: false }, axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: true, lineStyle: { color: col.guia, type: 'dashed' } }, max: (v: { max: number }) => Math.ceil((v.max || 1) * 1.2) },
      series: [{
        name: 'Acumulado', type: 'line', smooth: 0.35,
        // Valor escrito cada `paso` días con despacho y siempre en el último; el resto se ve al pasar el mouse
        data: porDia.map((v, i) => {
          acum += v
          const paso = Math.max(1, Math.ceil(dias.length / 8))
          const mostrar = i === dias.length - 1 || (v > 0 && i % paso === 0 && dias.length - 1 - i >= paso)
          return { value: acum, label: { show: mostrar } }
        }),
        symbol: 'circle', symbolSize: 8, showSymbol: true,
        itemStyle: { color: col.azul },
        label: { ...col.pill, position: 'top', distance: 8, formatter: (p: { value: number }) => `${num(p.value)} ${U}` },
        labelLayout: { hideOverlap: true },
        emphasis: { scale: 1.4, focus: 'series', itemStyle: { shadowBlur: 12, shadowColor: col.brillo } },
        lineStyle: { width: 2.5, color: col.azul },
        areaStyle: { opacity: 0.1, color: col.azul },
      }],
    }
  }, [filtrados, dias, U, oscuro]) // eslint-disable-line react-hooks/exhaustive-deps

  const ultimas = remisiones.slice(0, 6)

  // Traslados entre bodegas (solo el administrador), en la unidad elegida: ya incluidos en los viajes y la cantidad
  const traslados = useMemo(() => {
    const ls = filtrados.filter(d => esTraslado(d) && esMaterial(d) && d.unidad === U)
    const resumen = (x: Despacho[]) => ({ viajes: new Set(x.map(d => d.planta + d.remision)).size, cant: x.reduce((a, d) => a + d.cantidad, 0) })
    return {
      ...resumen(ls),
      destinos: [...new Set(ls.map(d => d.destino))].map(destino => ({ destino, ...resumen(ls.filter(d => d.destino === destino)) })).sort((a, b) => b.cant - a.cant),
    }
  }, [filtrados, U])

  // ── Programación (Zoho Creator) frente a lo despachado ──
  const pg = useProgramacion()
  const opcProgDia = useMemo<Opciones>(() => {
    const ds = [...new Set(pg.filas.map(f => f.fecha))].sort()
    const suma = (d: string, k: 'programado' | 'despachado') => exacto(pg.filas.filter(f => f.fecha === d).reduce((a, f) => a + f[k], 0))
    return {
      grid: { left: 8, right: 8, top: 36, bottom: 4, containLabel: true },
      tooltip: { trigger: 'axis', ...tip, valueFormatter: (v: number) => `${num(v)} ${U}` },
      legend: { top: 4, left: 4, itemGap: 18, icon: 'circle', itemWidth: 10, itemHeight: 10, textStyle: { color: col.texto, fontSize: 11, fontWeight: 600 } },
      xAxis: { type: 'category', data: ds.map(fechaCorta), axisLabel: { color: col.texto, fontSize: 11, fontWeight: 600, margin: 12 }, axisLine: { lineStyle: { color: col.linea } }, axisTick: { show: false } },
      yAxis: { type: 'value', axisLabel: { show: false }, axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: true, lineStyle: { color: col.guia, type: 'dashed' } } },
      series: [
        { name: 'Programado', type: 'bar', barMaxWidth: 22, barGap: '15%', itemStyle: { color: oscuro ? 'rgba(148,163,184,.5)' : '#cbd5e1', borderRadius: [4, 4, 0, 0] }, data: ds.map(d => suma(d, 'programado')) },
        { name: 'Despachado', type: 'bar', barMaxWidth: 22, itemStyle: { color: '#3B82F6', borderRadius: [4, 4, 0, 0] }, data: ds.map(d => suma(d, 'despachado')) },
      ],
    }
  }, [pg.filas, U, oscuro]) // eslint-disable-line react-hooks/exhaustive-deps
  // Programado por material (mismos colores que el material despachado)
  const progMat = useMemo(() => {
    const m = new Map<string, { nombre: string; cant: number }>()
    for (const f of pg.filas) if (f.programado) {
      const x = m.get(f.clave) ?? { nombre: f.material, cant: 0 }
      x.cant += f.programado
      m.set(f.clave, x)
    }
    return [...m.entries()].map(([clave, x]) => ({ clave, ...x })).sort((a, b) => b.cant - a.cant)
  }, [pg.filas])
  const opcProgMat = useMemo<Opciones>(() => ({
    tooltip: { trigger: 'item', ...tip, formatter: (p: { name: string; value: number; percent: number }) => `${escHtml(p.name)}<br/><b>${num(p.value)} ${U}</b> · ${pct(pg.tot.programado ? p.value / pg.tot.programado * 100 : 0)}` },
    series: [{
      type: 'pie', radius: ['58%', '84%'], itemStyle: { borderRadius: 6, borderColor: col.tip, borderWidth: 2 },
      label: { show: true, position: 'center', formatter: () => `{a|${num(pg.tot.programado)}}\n{b|${U} programadas}`, rich: { a: { fontSize: 24, fontWeight: 700, color: col.fuerte }, b: { fontSize: 12, color: col.texto, padding: [4, 0, 0, 0] } } },
      data: progMat.map(x => ({ name: x.nombre, value: exacto(x.cant), itemStyle: { color: pg.colorProg(x.clave) } })),
    }],
  }), [progMat, pg.tot.programado, U, oscuro]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`tab-graficas ${cargando ? 'cargando' : ''}`}>
      <div className={`kpi-grid kpi-fila ${desglose ? 'con-desglose' : ''}`}>
        <Kpi label="Remisiones (viajes)" color="var(--k1)" icono={I.camion}
          detalle={k.pico ? <>
            <Fila color="var(--k1)" txt={`Día pico · ${fechaCorta(k.pico[0])}`} val={`${num(k.pico[1])} viajes`} />
            {[...k.mats].sort((a, b) => b.viajes - a.viajes).map(x => <Fila key={x.m + x.u} color={cMat(x.m, x.familia)} txt={nombreMaterial(x.m)} val={`${num(x.viajes)} viajes`} />)}
          </> : 'Sin despachos en el periodo'}>
          {num(k.viajes)}
        </Kpi>
        <Kpi label="Cantidad despachada" color="var(--k2)" icono={I.peso}
          detalle={k.mats.length ? [...k.mats].sort((a, b) => a.u.localeCompare(b.u) || b.cant - a.cant).filter(x => x.cant > 0).map(x =>
            <Fila key={x.m + x.u} color={cMat(x.m, x.familia)} txt={nombreMaterial(x.m)} val={`${num(x.cant)} ${x.u}`} />) : 'Material, sin fletes'}>
          {Object.keys(k.cant).length ? Object.entries(k.cant).map(([u, n]) => <span key={u} className="kpi-par">{num(n)}<span className="kpi-unit">{u}</span></span>) : '—'}
        </Kpi>
        {traslados.viajes > 0 && (
          <Kpi label="Traslados entre bodegas" color="var(--k2)" icono={I.camion}
            detalle={<>
              {traslados.destinos.map(x => <Fila key={x.destino} color="var(--k2)" txt={x.destino} val={`${num(x.viajes)} · ${num(x.cant)} ${U}`} />)}
              <Fila color="var(--k1)" txt="Despachos a clientes" val={`${num(k.viajes - traslados.viajes)} · ${num((k.cant[U] ?? 0) - traslados.cant)} ${U}`} />
            </>}>
            {num(traslados.viajes)}<span className="kpi-unit">viajes · {num(traslados.cant)} {U}</span>
          </Kpi>
        )}
        {pg.asignada && (
          <Kpi label="Programado" color="var(--k3)" icono={I.etiqueta}
            detalle={<>
              <Fila color="var(--k1)" txt="Despachado de lo programado" val={`${num(pg.tot.despachado)} ${U}`} />
              <Fila color="var(--danger)" txt="Pendiente" val={`${num(pg.tot.pendiente)} ${U}`} />
              <Fila color="var(--success)" txt="Cumplimiento" val={pct(pg.tot.cumplimiento)} />
            </>}>
            {num(pg.tot.programado)}<span className="kpi-unit">{U}</span>
          </Kpi>
        )}
        <Kpi label="Días con despacho" color="var(--k4)" icono={I.etiqueta}
          detalle={<>
            <Fila color="var(--k4)" txt="Días hábiles del periodo" val={num(k.habiles)} />
            <Fila color="var(--p-86)" txt="Hábiles sin despacho" val={num(k.habiles - k.habilesCon)} />
            {k.noHabilesCon.length > 0 && <Fila color="var(--danger)" txt="Domingos o festivos con despacho" val={num(k.noHabilesCon.length)} />}
          </>}>
          {num(k.habilesCon)}<span className="kpi-unit">de {num(k.habiles)} días hábiles</span>
        </Kpi>
        <Kpi label="Despachos de hoy" color="var(--k5)" icono={I.reloj}
          detalle={k.remHoy ? [...k.mats].filter(x => x.viajesHoy).sort((a, b) => b.viajesHoy - a.viajesHoy).map(x =>
            <Fila key={x.m + x.u} color={cMat(x.m, x.familia)} txt={nombreMaterial(x.m)} val={`${num(x.viajesHoy)} · ${num(x.cantHoy)} ${x.u}`} />) : 'Aún sin despachos hoy'}>
          {num(k.remHoy)}<span className="kpi-unit">{k.remHoy === 1 ? 'viaje' : 'viajes'}</span>
          {k.remHoy > 0 && <span className="kpi-unit">· {textoCantidad(k.cantHoy)}</span>}
        </Kpi>
      </div>
      {/* Celular: las tarjetas muestran solo la cifra; el desglose se abre con este botón */}
      <button type="button" className="btn-desglose" aria-expanded={desglose} onClick={() => setDesglose(d => !d)}>{desglose ? 'Ocultar desglose' : 'Ver desglose'}</button>

        <Tarjeta titulo="Despachos por día" desc={`${U === 't' ? 'Toneladas' : 'Metros cúbicos'} por material, con los mismos colores de la torta; la línea son los viajes. Clic en un día para filtrarlo`}
>
          <Grafica opciones={opcDias} alto={320} etiqueta="Despachos por día" alClic={n => {
            const x = diasEntre(desde, hasta).find(d => fechaCorta(d) === n)
            if (x) setDia(dia === x ? '' : x)
          }} />
        </Tarjeta>

      <div className="grid-2-1">
        <Tarjeta titulo="Cantidad acumulada del periodo" desc={`Lo despachado en ${U}, sumado día a día desde el inicio del periodo`}>
          <Grafica opciones={opcValorDia} alto={260} etiqueta="Cantidad acumulada" />
        </Tarjeta>
        <Tarjeta titulo="Por material" desc="Participación de cada material. Clic para filtrar">
          <Grafica opciones={opcMaterial} alto={240} etiqueta="Cantidad por material" alClic={m => setMaterial(material === m ? '' : m)} />
          <div className="leyenda">
            {(() => {
              const filas = porMaterial.filter(x => x.cant > 0)
              const total = filas.reduce((a, x) => a + x.cant, 0)
              return filas.map(x => (
                <button key={x.material} className={`leyenda-item ${material === x.material ? 'on' : ''}`} onClick={() => setMaterial(material === x.material ? '' : x.material)}>
                  <span className="leyenda-color" style={{ background: cMat(x.material, x.familia) }} />
                  <span>{nombreMaterial(x.material)}</span>
                  <span className="leyenda-cant">{num(x.cant)} {U}</span>
                  <span className="leyenda-pct">{pct(total ? x.cant / total * 100 : 0)}</span>
                </button>
              ))
            })()}
          </div>
        </Tarjeta>
      </div>

      <div className="grid-2-1">
        <Tarjeta titulo="Materiales" desc={`Viajes, cantidad y participación de lo despachado en ${U}. Clic en una fila para filtrar`}>
          <div className="tabla-scroll">
            <table className="table">
              <thead><tr><th>Material</th><th className="r">Viajes</th><th className="r">Cantidad</th><th className="r">Part.</th></tr></thead>
              <tbody>
                {porMaterial.map(x => (
                  <tr key={x.material} className={`clickable ${material === x.material ? 'sel' : ''}`} onClick={() => setMaterial(material === x.material ? '' : x.material)}>
                    <td><span className="punto" style={{ background: cMat(x.material, x.familia) }} />{nombreMaterial(x.material)}</td>
                    <td className="r">{num(x.viajes)}</td>
                    <td className="r">{x.cant ? `${num(x.cant)} ${U}` : '—'}</td>
                    <td className="r">{x.cant ? pct(x.part) : '—'}</td>
                  </tr>
                ))}
                {!porMaterial.length && <tr><td colSpan={4} className="vacio">Sin datos</td></tr>}
              </tbody>
            </table>
          </div>
        </Tarjeta>
        <div className="columna">
          <Tarjeta titulo="Por planta" desc={`Cantidad y viajes en ${U} de cada planta. Clic para filtrar`}>
            <div className="plantas">
              {porPlanta.map(p => {
                const max = porPlanta[0]?.cant || 1
                return (
                  <button key={p.p} className={`planta-fila ${planta === p.p ? 'on' : ''}`} onClick={() => setPlanta(planta === p.p ? '' : p.p)}>
                    <div className="planta-cab">
                      <span><span className="punto" style={{ background: COLOR_PLANTA[p.p] ?? 'var(--p-86)' }} />{p.p}</span>
                      <strong>{num(p.cant)} {U}</strong>
                    </div>
                    <div className="barra-fondo"><div className="barra" style={{ width: `${p.cant / max * 100}%`, background: COLOR_PLANTA[p.p] ?? 'var(--p-86)' }} /></div>
                    <span className="planta-sub">{num(p.viajes)} viajes</span>
                  </button>
                )
              })}
              {!porPlanta.length && <p className="vacio">Sin datos</p>}
            </div>
          </Tarjeta>
          <Tarjeta titulo="Últimos despachos" desc="Remisiones más recientes. Clic para ver el documento">
            <div className="ultimos">
              {ultimas.map(r => (
                <button key={r.planta + r.remision} className="ultimo" onClick={() => abrir(r)}>
                  <span className="ultimo-dot" style={{ background: cMat((r.lineas.find(esMaterial) ?? r.lineas[0]).material, r.lineas[0].familia) }} />
                  <span className="ultimo-txt">
                    <strong>{r.remision}</strong>
                    <span>{fechaNum(r.fecha)} · {r.materiales} · {r.placa || 'sin placa'}</span>
                  </span>
                  <span className="ultimo-val">{textoCantidad(r.cantidad)}</span>
                </button>
              ))}
              {!ultimas.length && <p className="vacio">Sin despachos</p>}
            </div>
          </Tarjeta>
        </div>
      </div>

      {pg.asignada && (
        <>
          <h3 className="seccion-titulo">Programación vs despachos</h3>
          <div className="grid-2-1">
            <Tarjeta titulo="Programado vs despachado por día" desc={`${U === 't' ? 'Toneladas' : 'Metros cúbicos'} que Gravicon programó frente a las despachadas (remisiones). El detalle está en la pestaña Detalle`}>
              {pg.filas.length ? <Grafica opciones={opcProgDia} alto={280} etiqueta="Programado vs despachado por día" /> : <p className="vacio">Sin programación en el periodo</p>}
            </Tarjeta>
            <Tarjeta titulo="Programado por material" desc="Mismos colores que el material despachado">
              {progMat.length ? <>
                <Grafica opciones={opcProgMat} alto={240} etiqueta="Programado por material" />
                <div className="leyenda">
                  {progMat.map(x => (
                    <div key={x.clave} className="leyenda-item">
                      <span className="leyenda-color" style={{ background: pg.colorProg(x.clave) }} />
                      <span>{x.nombre}</span>
                      <span className="leyenda-cant">{num(x.cant)} {U}</span>
                      <span className="leyenda-pct">{pct(pg.tot.programado ? x.cant / pg.tot.programado * 100 : 0)}</span>
                    </div>
                  ))}
                </div>
              </> : <p className="vacio">Sin programación en el periodo</p>}
            </Tarjeta>
          </div>
        </>
      )}

      <Tarjeta titulo="Cantidad por mes" desc={`${U === 't' ? 'Toneladas' : 'Metros cúbicos'} de cada material, mes a mes, desde el inicio${porMes.conProg ? ': programado (Prog.) y despachado (Desp.)' : ''}${historial.some(esTraslado) ? '. Lo despachado incluye los traslados entre bodegas' : ''}. No depende del periodo de arriba; sí de planta y material. Clic en una fila para filtrar`}>
        <div className="tabla-scroll">
          <table className="table tabla-mes">
            <thead>
              <tr>
                <th rowSpan={porMes.conProg ? 2 : 1}>Material</th>
                {porMes.meses.map(m => <th key={m} className={porMes.conProg ? 'center grupo' : 'r'} colSpan={porMes.conProg ? 2 : 1}>{mesCorto(m)}</th>)}
                <th className={porMes.conProg ? 'center grupo' : 'r'} colSpan={porMes.conProg ? 2 : 1}>Total</th>
              </tr>
              {porMes.conProg && (
                <tr>
                  {[...porMes.meses, 'total'].map(m => [<th key={m + 'p'} className="r sub grupo">Prog.</th>, <th key={m + 'd'} className="r sub">Desp.</th>])}
                </tr>
              )}
            </thead>
            <tbody>
              {porMes.lista.map(x => {
                const celdas = (mapa: Map<string, number>) => porMes.meses.map(m => mapa.get(m))
                const v = (n?: number) => (n ? num(n) : '—')
                return (
                  <tr key={x.clave} className={`${x.material ? 'clickable' : ''} ${material === x.material ? 'sel' : ''}`}
                    onClick={() => x.material && setMaterial(material === x.material ? '' : x.material)}>
                    <td><span className="punto" style={{ background: x.material ? cMat(x.material, x.familia) : pgHist.colorProg(x.clave) }} />{x.nombre}</td>
                    {porMes.conProg
                      ? porMes.meses.map(m => [<td key={m + 'p'} className="r grupo prog">{v(x.prog.get(m))}</td>, <td key={m + 'd'} className="r">{v(x.desp.get(m))}</td>])
                      : celdas(x.desp).map((n, i) => <td key={i} className="r">{v(n)}</td>)}
                    {porMes.conProg && <td className="r grupo prog"><strong>{v(x.totProg)}</strong></td>}
                    <td className="r"><strong>{x.totDesp ? `${num(x.totDesp)} ${U}` : '—'}</strong></td>
                  </tr>
                )
              })}
              {!porMes.lista.length && <tr><td colSpan={(porMes.meses.length + 1) * (porMes.conProg ? 2 : 1) + 1} className="vacio">Sin datos</td></tr>}
            </tbody>
            {porMes.lista.length > 0 && (
              <tfoot>
                <tr>
                  <td><strong>Total</strong></td>
                  {porMes.meses.map(m => [
                    porMes.conProg && <td key={m + 'p'} className="r grupo prog"><strong>{porMes.totProg.get(m) ? num(porMes.totProg.get(m)!) : '—'}</strong></td>,
                    <td key={m + 'd'} className="r"><strong>{porMes.totDesp.get(m) ? num(porMes.totDesp.get(m)!) : '—'}</strong></td>,
                  ])}
                  {porMes.conProg && <td className="r grupo prog"><strong>{num(porMes.totalProg)}</strong></td>}
                  <td className="r"><strong>{num(porMes.totalDesp)} {U}</strong></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Tarjeta>
    </div>
  )
}
