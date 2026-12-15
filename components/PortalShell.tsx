'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import RemisionModal from './RemisionModal'
import { useTema } from './Tema'
import { SOPORTE } from '@/lib/politicas'
import { FiltroCliente, FiltroFechas, FiltroLista } from './Filtros'
import { TIPOS, tipoDe,
  INICIO_DATOS, agruparRemisiones, colorMaterial, esMaterial, fechaCorta, fechaNum, iso, nombreMaterial, type Despacho, type Remision,
} from '@/lib/cliente/datos'

const REFRESCO_MS = 60_000 // el servidor revisa la hoja cada 30 s; la hoja se actualiza desde Novasoft cada 10 min

/** «Ding» de dos notas para los despachos nuevos, hecho con Web Audio (sin archivos de sonido) */
function sonarDing(ctx: AudioContext) {
  const t0 = ctx.currentTime
  ;[[880, 0], [1318.5, 0.14]].forEach(([frec, desfase]) => {
    const osc = ctx.createOscillator()
    const vol = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = frec
    vol.gain.setValueAtTime(0.0001, t0 + desfase)
    vol.gain.exponentialRampToValueAtTime(0.25, t0 + desfase + 0.02)
    vol.gain.exponentialRampToValueAtTime(0.0001, t0 + desfase + 0.6)
    osc.connect(vol).connect(ctx.destination)
    osc.start(t0 + desfase)
    osc.stop(t0 + desfase + 0.65)
  })
}

const DESDE_TODO = INICIO_DATOS

function rango(preset: string): [string, string] {
  const h = new Date()
  const d = (y: number, m: number, dia: number) => iso(new Date(y, m, dia))
  switch (preset) {
    // Todo el historial: el servidor devuelve lo que haya desde esta fecha; las gráficas arrancan en el primer despacho real
    case 'todo': return [DESDE_TODO, iso(h)]
    case 'hoy': return [iso(h), iso(h)]
    case 'ayer': { const a = d(h.getFullYear(), h.getMonth(), h.getDate() - 1); return [a, a] }
    case '7': return [d(h.getFullYear(), h.getMonth(), h.getDate() - 6), iso(h)]
    case '30': return [d(h.getFullYear(), h.getMonth(), h.getDate() - 29), iso(h)]
    case 'anterior': return [d(h.getFullYear(), h.getMonth() - 1, 1), d(h.getFullYear(), h.getMonth(), 0)]
    default: return [d(h.getFullYear(), h.getMonth(), 1), iso(h)]
  }
}
const PRESETS = [
  { id: 'todo', t: 'Todo' }, { id: 'hoy', t: 'Hoy' }, { id: 'ayer', t: 'Ayer' }, { id: '7', t: '7 días' }, { id: 'mes', t: 'Este mes' }, { id: 'anterior', t: 'Mes anterior' }, { id: '30', t: 'Últimos 30 días' },
]
const VISTAS = [
  { id: 'graficas', t: 'Gráficas', href: '/graficas' },
  { id: 'detalle', t: 'Remisiones', href: '/detalle' },
  { id: 'programar', t: 'Programar', href: '/programar' },
]
/** Nombre largo de cada vista en el menú lateral */
const NOMBRE_MENU: Record<string, string> = { graficas: 'Resumen y gráficas', detalle: 'Remisiones', programar: 'Programar despachos' }

interface Ctx {
  nombre: string
  esAdmin: boolean
  cliente: string // NIT elegido por el administrador ('' = todos); para los clientes siempre ''
  desde: string
  hasta: string
  cargando: boolean
  datos: Despacho[]
  /** Número de color fijo de cada material (lo asigna el servidor; no cambia con los filtros) */
  colores: Record<string, number>
  /** Color fijo de un material (el mismo de las gráficas) */
  colorDe: (material: string) => string
  /** Filtros de planta, material y búsqueda, sin fechas ni día (para vistas de todo el historial) */
  pasaFiltros: (d: Despacho) => boolean
  /** Plantas marcadas en el filtro (null = todas) */
  selPlantas: string[] | null
  /** Materiales marcados en el filtro (null = todos) */
  selMateriales: string[] | null
  filtrados: Despacho[]
  remisiones: Remision[]
  nuevas: Set<string>
  unidades: string[]
  U: string
  setUnidad: (u: string) => void
  dia: string
  setDia: (d: string) => void
  material: string
  setMaterial: (m: string) => void
  planta: string
  setPlanta: (p: string) => void
  abrir: (r: Remision) => void
}
const Contexto = createContext<Ctx | null>(null)
export function useDespachos() {
  const c = useContext(Contexto)
  if (!c) throw new Error('useDespachos fuera del portal')
  return c
}

function haceCuanto(ms: number) {
  const s = Math.round(ms / 1000)
  if (s < 10) return 'ahora'
  if (s < 60) return `hace ${s} s`
  return `hace ${Math.round(s / 60)} min`
}

const IconoGraficas = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></svg>
)
const IconoCalendario = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
)
const IconoTema = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" /></svg>
)
const IconoSalir = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
)
const IconoLlave = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
)
const IconoUsuarios = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
)
const IconoVista = ({ id }: { id: string }) => (id === 'graficas' ? <IconoGraficas /> : id === 'programar' ? <IconoCalendario /> : <IconoLista />)
const IconoLista = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></svg>
)

export default function PortalShell({ nombre, correo, esAdmin, children }: { nombre: string; correo: string; esAdmin: boolean; children: React.ReactNode }) {
  const router = useRouter()
  const ruta = usePathname()
  const vista = ruta.startsWith('/detalle') ? 'detalle' : ruta.startsWith('/programar') ? 'programar' : ruta.startsWith('/configuracion') ? 'configuracion' : 'graficas'
  const enConfig = vista === 'configuracion' // sin encabezado ni filtros de despachos

  // Administrador: cliente elegido ('' = todos) y lista de clientes para el filtro
  const [cliente, setCliente] = useState('')
  const [clientes, setClientes] = useState<{ nit: string; nombre: string }[]>([])
  // Menú de la cuenta (usuarios, contraseña, tema y salir): se cierra con clic afuera o Escape
  const { tema, alternar: alternarTema } = useTema()
  const [cuentaAbierta, setCuentaAbierta] = useState(false)
  useEffect(() => {
    if (!cuentaAbierta) return
    const fuera = (e: PointerEvent) => { if (!(e.target as Element).closest?.('[data-cuenta]')) setCuentaAbierta(false) }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setCuentaAbierta(false) }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', tecla) }
  }, [cuentaAbierta])
  // Celular: los filtros van plegados en un botón para que las cifras se vean de una vez
  const [verFiltros, setVerFiltros] = useState(false)
  // Barra lateral oculta (solo íconos), recordada en este navegador
  const [colapsada, setColapsada] = useState(false)
  useEffect(() => { try { setColapsada(localStorage.getItem('pcd-menu') === 'colapsado') } catch { /* sin almacenamiento */ } }, [])
  const alternarColapso = useCallback(() => setColapsada(c => {
    try { localStorage.setItem('pcd-menu', c ? 'abierto' : 'colapsado') } catch { /* sin almacenamiento */ }
    return !c
  }), [])
  // Por defecto se ve todo el historial
  const [preset, setPreset] = useState('todo')
  const [desde, setDesde] = useState(() => rango('todo')[0])
  const [hasta, setHasta] = useState(() => rango('todo')[1])
  const [datos, setDatos] = useState<Despacho[]>([])
  const [colores, setColores] = useState<Record<string, number>>({})
  const colorDe = useCallback((m: string) => (m in colores ? colorMaterial(colores[m]) : 'var(--p-86)'), [colores])
  const [actualizado, setActualizado] = useState('')
  const [revisado, setRevisado] = useState(0)
  const [ahora, setAhora] = useState(() => Date.now())
  const [cargando, setCargando] = useState(true)
  const [refrescando, setRefrescando] = useState(false)
  const [error, setError] = useState('')
  // Selección múltiple como en Gravicon-Vision; null = todas
  const [selPlantas, setSelPlantas] = useState<string[] | null>(null)
  const [selMateriales, setSelMateriales] = useState<string[] | null>(null)
  // Las gráficas filtran con un clic a un solo valor (planta o material)
  const planta = selPlantas?.length === 1 ? selPlantas[0] : ''
  const material = selMateriales?.length === 1 ? selMateriales[0] : ''
  const setPlanta = useCallback((x: string) => setSelPlantas(x ? [x] : null), [])
  const setMaterial = useCallback((x: string) => setSelMateriales(x ? [x] : null), [])
  // Lista de clientes del administrador: solo los que tienen datos con las fechas, plantas y materiales puestos
  useEffect(() => {
    if (!esAdmin || !desde || !hasta || desde > hasta) return
    const ctrl = new AbortController()
    const q = new URLSearchParams({ desde, hasta })
    for (const x of selPlantas ?? []) q.append('planta', x)
    for (const x of selMateriales ?? []) q.append('material', x)
    fetch(`/api/admin/clientes?${q}`, { cache: 'no-store', signal: ctrl.signal })
      .then(r => (r.ok ? r.json() : null))
      .then(c => {
        if (!c?.clientes) return
        const lista: { nit: string; nombre: string }[] = c.clientes
        // El cliente elegido sigue en la lista aunque no tenga datos con los filtros nuevos, para poder verlo y quitarlo
        setClientes(prev => {
          const elegido = prev.find(x => x.nit === cliente)
          return elegido && !lista.some(x => x.nit === cliente) ? [elegido, ...lista] : lista
        })
      })
      .catch(() => { /* sin la lista, el administrador ve todos */ })
    return () => ctrl.abort()
  }, [esAdmin, desde, hasta, selPlantas, selMateriales, cliente])
  // Despachos a clientes o traslados entre bodegas (solo el administrador los recibe, y solo con «Todos los clientes»)
  const [selTipos, setSelTipos] = useState<string[] | null>(null)
  const elegirCliente = useCallback((nit: string) => { setCliente(nit); if (nit) setSelTipos(null) }, [])
  const [dia, setDia] = useState('')
  const [buscar, setBuscar] = useState('')
  const [unidadSel, setUnidad] = useState('')
  const [abierta, setAbierta] = useState<Remision | null>(null)
  const [nuevas, setNuevas] = useState<Set<string>>(new Set())
  const [aviso, setAviso] = useState('')
  const conocidas = useRef<Set<string> | null>(null)
  // Notificaciones del navegador al llegar despachos nuevos (se activan con el botón «En vivo»)
  const [notificar, setNotificar] = useState(false)
  const notificarRef = useRef(false)
  notificarRef.current = notificar
  const [sinVer, setSinVer] = useState(0)
  // El navegador solo deja sonar audio después de un clic: el contexto se crea al activar «En vivo»
  const audio = useRef<AudioContext | null>(null)
  const prepararAudio = useCallback(() => {
    try {
      audio.current ??= new AudioContext()
      if (audio.current.state === 'suspended') audio.current.resume().catch(() => {})
    } catch { /* navegador sin Web Audio: solo notificación */ }
  }, [])
  // Versión que tiene el navegador de los despachos del rango actual (ETag): si no cambió, el servidor responde 304
  const etag = useRef('')
  useEffect(() => {
    try {
      if (localStorage.getItem('pcd-notificar') === 'si' && 'Notification' in window && Notification.permission === 'granted') setNotificar(true)
    } catch { /* sin almacenamiento */ }
  }, [])
  const alternarNotificar = useCallback(async () => {
    if (!('Notification' in window)) { setAviso('Este navegador no permite notificaciones'); return }
    let nuevo = !notificarRef.current
    if (nuevo) prepararAudio()
    if (nuevo && Notification.permission !== 'granted') {
      const permiso = Notification.permission === 'denied' ? 'denied' : await Notification.requestPermission()
      if (permiso !== 'granted') {
        setAviso('Notificaciones bloqueadas: actívelas en el candado de la barra de direcciones')
        nuevo = false
      }
    }
    setNotificar(nuevo)
    if (nuevo) {
      setAviso('Le avisaremos con sonido cuando llegue un despacho nuevo')
      if (audio.current) sonarDing(audio.current) // muestra del sonido
    }
    try { localStorage.setItem('pcd-notificar', nuevo ? 'si' : 'no') } catch { /* sin almacenamiento */ }
  }, [prepararAudio])
  // Si quedó activo de una visita anterior, el audio se habilita con el primer clic en la página
  useEffect(() => {
    if (!notificar) return
    const alClic = () => prepararAudio()
    document.addEventListener('pointerdown', alClic, { once: true })
    return () => document.removeEventListener('pointerdown', alClic)
  }, [notificar, prepararAudio])

  const salir = useCallback(async () => {
    await fetch('/api/logout', { method: 'POST' }).catch(() => {})
    router.replace('/login')
    router.refresh()
  }, [router])

  // Carga y refresco automático; al refrescar marca las remisiones que no estaban antes
  const cargar = useCallback(async (silencioso: boolean, signal?: AbortSignal) => {
    if (silencioso) setRefrescando(true)
    else { setCargando(true); setError('') }
    try {
      const r = await fetch(`/api/despachos?${new URLSearchParams({ desde, hasta, ...(cliente ? { cliente } : {}) })}`, {
        signal, cache: 'no-store', headers: silencioso && etag.current ? { 'If-None-Match': etag.current } : {},
      })
      // Sesión vencida o términos sin aceptar: carga completa para que el servidor decida (login o /aceptar), sin bucles
      if (r.status === 401) { window.location.replace('/login'); return }
      // 304: nada cambió desde la última consulta; solo se marca la hora de revisión
      if (r.status === 304) { setRevisado(Date.now()); setError(''); return }
      const cuerpo = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(cuerpo.error ?? 'No se pudieron cargar los despachos')
      const lista: Despacho[] = cuerpo.despachos
      const claves = new Set(lista.map(d => `${d.planta}|${d.remision}`))
      if (conocidas.current) {
        const n = [...claves].filter(k => !conocidas.current!.has(k))
        if (n.length) {
          setNuevas(prev => new Set([...prev, ...n]))
          const texto = n.length === 1 ? '1 despacho nuevo' : `${n.length} despachos nuevos`
          setAviso(texto)
          if (document.visibilityState !== 'visible') setSinVer(x => x + n.length)
          if (notificarRef.current && audio.current) sonarDing(audio.current)
          if (notificarRef.current && 'Notification' in window && Notification.permission === 'granted') {
            const nuevos = lista.filter(d => n.includes(`${d.planta}|${d.remision}`))
            const detalle = [...new Set(nuevos.map(d => `${d.remision} · ${d.planta} · ${d.placa}`))].slice(0, 3).join('\n')
            try {
              const noti = new Notification(`Gravicon · ${texto}`, { body: detalle, icon: '/icono-g.png', tag: 'despachos-nuevos' })
              noti.onclick = () => { window.focus(); noti.close() }
            } catch { /* p. ej. Chrome en Android solo notifica con service worker: queda el aviso en pantalla */ }
          }
        }
      }
      conocidas.current = claves
      etag.current = r.headers.get('etag') ?? ''
      setDatos(lista)
      if (cuerpo.colores) setColores(cuerpo.colores)
      setActualizado(cuerpo.actualizado)
      setRevisado(Date.now())
      setError('')
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message)
    } finally {
      if (!signal?.aborted) { setCargando(false); setRefrescando(false) }
    }
  }, [desde, hasta, cliente, router])

  useEffect(() => {
    if (!desde || !hasta || desde > hasta) return
    const ctrl = new AbortController()
    conocidas.current = null
    etag.current = ''
    setNuevas(new Set())
    cargar(false, ctrl.signal)
    const t = setInterval(() => { if (document.visibilityState === 'visible' || notificarRef.current) cargar(true) }, REFRESCO_MS)
    const alVolver = () => { if (document.visibilityState === 'visible') { setSinVer(0); cargar(true) } }
    document.addEventListener('visibilitychange', alVolver)
    return () => { ctrl.abort(); clearInterval(t); document.removeEventListener('visibilitychange', alVolver) }
  }, [desde, hasta, cargar])

  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 10_000); return () => clearInterval(t) }, [])
  // Con la pestaña en segundo plano, el título muestra cuántos despachos nuevos hay sin ver: «(2) Mis despachos»
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, '')
    document.title = sinVer ? `(${sinVer}) ${base}` : base
  }, [sinVer])
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 6000); return () => clearTimeout(t) }, [aviso])
  useEffect(() => { setCuentaAbierta(false) }, [ruta])

  const pasaPlanta = useCallback((d: Despacho) => !selPlantas || selPlantas.includes(d.planta), [selPlantas])
  const pasaMaterial = useCallback((d: Despacho) => !selMateriales || selMateriales.includes(d.material), [selMateriales])
  const pasaBusqueda = useCallback((d: Despacho) => {
    const q = buscar.trim().toUpperCase()
    return !q || d.remision.toUpperCase().includes(q) || d.placa.includes(q)
  }, [buscar])
  const pasaTipo = useCallback((d: Despacho) => !selTipos || selTipos.includes(tipoDe(d)), [selTipos])
  const pasaFiltros = useCallback((d: Despacho) => pasaPlanta(d) && pasaMaterial(d) && pasaTipo(d) && pasaBusqueda(d), [pasaPlanta, pasaMaterial, pasaTipo, pasaBusqueda])
  // Cada lista muestra solo lo que hay en los datos con los demás filtros puestos. Lo ya elegido sigue en la lista
  // aunque se quede sin datos, para poder verlo y quitarlo.
  const plantas = useMemo(() => [...new Set([...(selPlantas ?? []),
    ...datos.filter(d => pasaMaterial(d) && pasaTipo(d) && pasaBusqueda(d) && (!dia || d.fecha === dia)).map(d => d.planta)])].sort(), [datos, selPlantas, pasaMaterial, pasaTipo, pasaBusqueda, dia])
  const materiales = useMemo(() => [...new Set([...(selMateriales ?? []),
    ...datos.filter(d => pasaPlanta(d) && pasaTipo(d) && pasaBusqueda(d) && (!dia || d.fecha === dia)).map(d => d.material)])].sort(), [datos, selMateriales, pasaPlanta, pasaTipo, pasaBusqueda, dia])
  const tipos = useMemo(() => {
    const hay = new Set(datos.filter(d => pasaPlanta(d) && pasaMaterial(d) && pasaBusqueda(d) && (!dia || d.fecha === dia)).map(tipoDe))
    return TIPOS.filter(t => hay.has(t) || selTipos?.includes(t))
  }, [datos, selTipos, pasaPlanta, pasaMaterial, pasaBusqueda, dia])
  const filtrados = useMemo(() => datos.filter(d => pasaFiltros(d) && (!dia || d.fecha === dia)), [datos, pasaFiltros, dia])
  const remisiones = useMemo(() => agruparRemisiones(filtrados), [filtrados])
  const unidades = useMemo(() => {
    const c = new Map<string, number>()
    for (const d of filtrados) if (esMaterial(d)) c.set(d.unidad, (c.get(d.unidad) ?? 0) + 1)
    return [...c.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0])
  }, [filtrados])
  const U = unidades.includes(unidadSel) ? unidadSel : unidades[0] ?? 't'

  function elegirPreset(id: string) {
    const [a, b] = rango(id)
    setPreset(id); setDesde(a); setHasta(b); setDia('')
  }
  // «Limpiar» también quita el filtro de fechas: vuelve a «Todo»
  const numFiltros = [selPlantas, selMateriales, selTipos, cliente, buscar].filter(Boolean).length
  const hayFiltros = !!(selPlantas || selMateriales || selTipos || dia || buscar || preset !== 'todo')
  const limpiar = () => { setSelPlantas(null); setSelMateriales(null); setSelTipos(null); setDia(''); setBuscar(''); elegirPreset('todo') }
  const cerrarModal = useCallback(() => setAbierta(null), [])

  const ctx: Ctx = {
    nombre, esAdmin, cliente, desde, hasta, cargando, datos, colores, colorDe, pasaFiltros, selPlantas, selMateriales, filtrados, remisiones, nuevas, unidades, U, setUnidad,
    dia, setDia, material, setMaterial, planta, setPlanta, abrir: setAbierta,
  }

  return (
    <Contexto.Provider value={ctx}>
      <div className="app">
        <aside className={`sidebar ${colapsada ? 'colapsada' : ''}`}>
          <div className="sidebar-header">
            <Link href="/graficas" className="sidebar-brand" aria-label="Gravicon — inicio">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {colapsada ? <img src="/icono-g.png" alt="Gravicon" className="sidebar-icono" /> : <img src="/logo-azul-informe.png" alt="Gravicon" />}
            </Link>
            <button className="collapse-btn" onClick={alternarColapso} aria-label={colapsada ? 'Expandir menú' : 'Ocultar menú'} title={colapsada ? 'Expandir menú' : 'Ocultar menú'}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {colapsada ? <polyline points="9 18 15 12 9 6" /> : <polyline points="15 18 9 12 15 6" />}
              </svg>
            </button>
          </div>
          <nav className="nav" aria-label="Menú">
            <div className="nav-modulos">
              {VISTAS.map(v => (
                <Link key={v.id} href={v.href} className={`nav-modulo ${vista === v.id ? 'active' : ''}`} aria-current={vista === v.id ? 'page' : undefined}
                  title={colapsada ? NOMBRE_MENU[v.id] : undefined}>
                  <IconoVista id={v.id} />
                  <span className="txt">{NOMBRE_MENU[v.id]}</span>
                </Link>
              ))}
            </div>
          </nav>
          <button type="button" className="yo" data-cuenta onClick={() => setCuentaAbierta(a => !a)} aria-haspopup="menu" aria-expanded={cuentaAbierta}
            aria-label={`Cuenta de ${nombre}`} title={colapsada ? nombre : undefined}>
            <span className="avatar" aria-hidden="true">{nombre.trim().charAt(0).toUpperCase()}</span>
            <span className="usuario-txt txt"><strong>{nombre}</strong><span>{esAdmin ? 'Administrador' : 'Cliente'}</span></span>
            <svg className="txt yo-flecha" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="8 10 12 6 16 10" /><polyline points="8 14 12 18 16 14" /></svg>
          </button>
        </aside>

        {cuentaAbierta && (
          <div className={`cuenta-menu ${colapsada ? 'junto' : ''}`} role="menu" data-cuenta>
            <p><b>{nombre}</b><small>{esAdmin ? 'Administrador' : 'Cliente'}</small></p>
            {esAdmin && (
              <Link role="menuitem" href="/configuracion" onClick={() => setCuentaAbierta(false)} aria-current={enConfig ? 'page' : undefined}><IconoUsuarios /> Usuarios</Link>
            )}
            {/* La contraseña solo la cambia soporte: pone una temporal nueva que el portal pide cambiar al entrar */}
            <a role="menuitem" href={`mailto:${SOPORTE}?subject=${encodeURIComponent(`Cambio de contraseña del portal de despachos: ${correo}`)}`}
              onClick={() => setCuentaAbierta(false)} title={`Escriba a soporte: ${SOPORTE}`}>
              <IconoLlave /> Cambiar contraseña (soporte)
            </a>
            <button type="button" role="menuitem" onClick={alternarTema}><IconoTema /> {tema === 'oscuro' ? 'Tema claro' : 'Tema oscuro'}</button>
            <button type="button" role="menuitem" className="salir" onClick={salir}><IconoSalir /> Salir</button>
          </div>
        )}
        {/* Celular: menú fijo abajo, al alcance del pulgar */}
        <nav className="menu-abajo" aria-label="Menú">
          {VISTAS.map(v => (
            <Link key={v.id} href={v.href} aria-current={vista === v.id ? 'page' : undefined}><IconoVista id={v.id} /><span>{v.t}</span></Link>
          ))}
        </nav>

        <div className={`main ${colapsada ? 'colapsada' : ''}`}>
          <header className="topbar-movil">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-azul-informe.png" alt="Gravicon" className="logo-movil" />
            <button type="button" className="avatar" data-cuenta onClick={() => setCuentaAbierta(a => !a)} aria-haspopup="menu" aria-expanded={cuentaAbierta} aria-label={`Cuenta de ${nombre}`}>
              {nombre.trim().charAt(0).toUpperCase()}
            </button>
          </header>

          <div className="contenido">
            {enConfig ? <div className="vista">{children}</div> : <>
            <div className="sticky-top">
              <header className="page-header">
                <div className="titulo-bloque">
                  <h1 className="page-title">{NOMBRE_MENU[vista]}</h1>
                  <span className="fuente">
                    Novasoft · Cuncía, Acacías y Usme
                    {actualizado && <> · datos de planta {actualizado.slice(11)} del {fechaNum(actualizado.slice(0, 10))}</>}
                  </span>
                </div>
                <div className="header-actions">
                  {/* Unidad de todas las cifras y gráficas (t o m³) */}
                  <div className="ver ver-unidad" role="group" aria-label="Unidad (gráficas y cifras)">
                    {(['t', 'm³'] as const).map(u => {
                      const hay = unidades.includes(u)
                      return (
                        <button key={u} type="button" className={u === U ? 'on' : ''} disabled={!hay} aria-pressed={u === U} onClick={() => setUnidad(u)}
                          title={hay ? (u === 't' ? 'Cifras y gráficas en toneladas' : 'Cifras y gráficas en metros cúbicos') : `No hay despachos en ${u === 't' ? 'toneladas' : 'metros cúbicos'} en este periodo`}>
                          {u === 't' ? 'Toneladas (t)' : 'Metros cúbicos (m³)'}
                        </button>
                      )
                    })}
                  </div>
                  {/* «Limpiar» en la misma fila que «Actualizar», como en Gravicon-Vision */}
                  <button className={`clear-filters ${hayFiltros ? '' : 'oculto'}`} tabIndex={hayFiltros ? 0 : -1} aria-hidden={!hayFiltros} onClick={limpiar} title="Quitar filtros">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                    <span>Limpiar{dia && ` (${fechaCorta(dia)})`}</span>
                  </button>
                  <>
                    <button className="action-btn" disabled={cargando || refrescando} onClick={() => cargar(true)} title="Vuelve a consultar los despachos">
                      <svg className={`icono-actualizar ${refrescando ? 'girando' : ''}`} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></svg>
                      {refrescando ? 'Actualizando…' : 'Actualizar'}
                    </button>
                    <button type="button" className={`en-vivo ${error ? 'sin-conexion' : ''} ${notificar ? 'notificando' : ''}`} onClick={alternarNotificar}
                      aria-pressed={notificar} title={notificar ? 'Notificaciones activas: clic para desactivarlas' : 'Clic para recibir una notificación cuando llegue un despacho nuevo'}>
                      <span className="pulso" />
                      {error ? 'Sin conexión' : 'En vivo'}
                      {revisado > 0 && !error && <span className="en-vivo-sub">· {haceCuanto(ahora - revisado)}</span>}
                      <svg className="campana" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" />{!notificar && <line x1="2" y1="2" x2="22" y2="22" />}
                      </svg>
                    </button>
                  </>
                </div>
              </header>
              <div className={`filter-group ${verFiltros ? 'abierto' : ''}`} role="group" aria-label="Filtros">
                <FiltroFechas desde={desde} hasta={hasta} preset={preset} presets={PRESETS} alElegirPreset={elegirPreset}
                  alCambiar={(a, b) => { setDesde(a); setHasta(b); setPreset(''); setDia('') }} />
                <button type="button" className={`btn-filtros ${numFiltros ? 'con' : ''}`} aria-expanded={verFiltros} onClick={() => setVerFiltros(v => !v)}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7" /><line x1="7" y1="12" x2="17" y2="12" /><line x1="10" y1="17" x2="14" y2="17" /></svg>
                  Filtros{numFiltros > 0 && <b>{numFiltros}</b>}
                </button>
                <FiltroLista etiqueta="Planta" opciones={plantas} sel={selPlantas} alCambiar={setSelPlantas} />
                <FiltroLista etiqueta="Material" opciones={materiales} sel={selMateriales} alCambiar={setSelMateriales} nombre={nombreMaterial} />
                {esAdmin && !cliente && <FiltroLista etiqueta="Tipo" opciones={tipos} sel={selTipos} alCambiar={setSelTipos} />}
                {esAdmin && <FiltroCliente clientes={clientes} sel={cliente} alCambiar={elegirCliente} />}
                <input className="filtro-buscar" type="search" value={buscar} placeholder="Remisión o placa" aria-label="Buscar remisión o placa" onChange={e => setBuscar(e.target.value)} />
              </div>
            </div>

            {error && !datos.length && (
              <div className="page-state error"><strong>No se pudieron leer los despachos</strong><p>{error}</p>
                <button className="action-btn" onClick={() => cargar(false)}>Reintentar</button></div>
            )}

            <div key={vista} className="vista">{children}</div>

            <p className="pie">Los datos vienen de Novasoft y se actualizan solos durante el día. Ante cualquier diferencia, prevalece la remisión emitida por Gravicon.</p>
            </>}
          </div>
        </div>

        {aviso && <div className="toast" role="status"><span className="pulso" /> {aviso}</div>}
        <RemisionModal abierta={abierta} remisiones={remisiones} cliente={nombre} alAbrir={setAbierta} alCerrar={cerrarModal} />
      </div>
    </Contexto.Provider>
  )
}
