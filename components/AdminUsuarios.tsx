'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import AdminAccesos, { type DatosAccesos } from './AdminAccesos'
import { cadaCuanto, fechaHora, hace, lugar } from '@/lib/cliente/accesos'

interface Cuenta {
  id: string
  correo: string
  nombre: string
  nits: string[]
  programacion: string[]
  activo: boolean
  creado: string
  esAdmin: boolean
  adminFijo?: boolean
  tieneCodigo?: boolean | null
  aceptacion?: { version: string; en: string; vigente: boolean } | null
}

async function llamar(metodo: string, cuerpo?: unknown) {
  const r = await fetch('/api/admin/usuarios', {
    method: metodo,
    headers: cuerpo === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error ?? 'No se pudo completar')
  return j
}

interface CodigoNuevo { correo: string; secreto: string; enlace: string; qr: string }

const vacia = { correo: '', nombre: '', nits: '', programacion: '', esAdmin: false }

/** Configuración → Usuarios (solo el administrador): crea cuentas de clientes y cambia lo que cada una ve. */
export default function AdminUsuarios() {
  const [cuentas, setCuentas] = useState<Cuenta[]>([])
  const [yo, setYo] = useState('')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [nueva, setNueva] = useState(vacia)
  const [guardando, setGuardando] = useState(false)
  const [editando, setEditando] = useState<string | null>(null)
  const [edicion, setEdicion] = useState({ nombre: '', nits: '', programacion: '' })
  const [buscar, setBuscar] = useState('')
  const [accesos, setAccesos] = useState<DatosAccesos | null>(null)
  const [errorAccesos, setErrorAccesos] = useState('')
  const [filtro, setFiltro] = useState('')
  const [codigo, setCodigo] = useState<CodigoNuevo | null>(null)
  const historialRef = useRef<HTMLDivElement>(null)

  const cargarAccesos = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/accesos')
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? 'No se pudo leer el registro de accesos')
      setAccesos(j)
      setErrorAccesos('')
    } catch (e) {
      setErrorAccesos((e as Error).message)
    }
  }, [])

  const cargar = useCallback(async () => {
    cargarAccesos()
    try {
      const j = await llamar('GET')
      setCuentas(j.usuarios)
      setYo(j.yo ?? '')
      setError('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setCargando(false)
    }
  }, [cargarAccesos])
  useEffect(() => { cargar() }, [cargar])

  async function crear(e: FormEvent) {
    e.preventDefault()
    setError('')
    setAviso('')
    setGuardando(true)
    try {
      const j = await llamar('POST', nueva)
      setAviso(`Cuenta creada para ${nueva.correo.trim().toLowerCase()}. Indíquele que entre al portal y use «¿Primera vez u olvidó la contraseña?» para crear su contraseña con el código que le llega al correo.`)
      if (j.codigo) setCodigo(j.codigo)
      setNueva(vacia)
      await cargar()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setGuardando(false)
    }
  }

  async function guardarEdicion(id: string) {
    setError('')
    setGuardando(true)
    try {
      await llamar('PATCH', { id, ...edicion })
      setEditando(null)
      await cargar()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setGuardando(false)
    }
  }

  async function cambiarActivo(c: Cuenta) {
    if (c.activo && !confirm(`¿Desactivar la cuenta de ${c.nombre}? No podrá entrar hasta que la active de nuevo.`)) return
    setError('')
    try {
      await llamar('PATCH', { id: c.id, activo: !c.activo })
      await cargar()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function cerrarSesiones(c: Cuenta) {
    if (!confirm(`¿Cerrar las sesiones abiertas de ${c.nombre} en todos sus equipos? Tendrá que volver a entrar con su contraseña.`)) return
    setError('')
    setAviso('')
    try {
      await llamar('PATCH', { id: c.id, cerrarSesiones: true })
      setAviso(`Se cerraron las sesiones de ${c.nombre}.`)
      await cargarAccesos()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function cambiarRol(c: Cuenta, accion: 'dar' | 'quitar' | 'codigo') {
    const pregunta = accion === 'dar'
      ? `¿Hacer administrador a ${c.nombre} (${c.correo})? Podrá ver todos los clientes y crear, cambiar y borrar cuentas, incluso dar este rol a otros. Se cerrarán sus sesiones abiertas.`
      : accion === 'quitar' ? `¿Quitar el rol de administrador a ${c.nombre}? Se cerrarán sus sesiones; si no tiene NIT, no podrá entrar.`
      : `¿Generar un código nuevo para ${c.nombre}? El de su app de autenticación deja de servir y se cierran sus sesiones.`
    if (!confirm(pregunta)) return
    setError('')
    setAviso('')
    try {
      const j = await llamar('PATCH', accion === 'codigo' ? { id: c.id, nuevoCodigo: true } : { id: c.id, admin: accion === 'dar' })
      if (j.codigo) setCodigo(j.codigo)
      else setAviso(`${c.nombre} ya no es administrador.`)
      await cargar()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function borrar(c: Cuenta) {
    const escrito = prompt(`Borrar la cuenta de ${c.nombre} (${c.correo}) es definitivo: se elimina la cuenta, su historial de accesos y su aceptación de términos. No se puede deshacer.\n\nPara confirmar, escriba el correo de la cuenta:`)
    if (escrito === null) return
    if (escrito.trim().toLowerCase() !== c.correo) { setError('El correo escrito no coincide. No se borró la cuenta.'); return }
    setError('')
    setAviso('')
    try {
      await llamar('DELETE', { id: c.id, correo: c.correo })
      setAviso(`Se borró la cuenta de ${c.nombre} (${c.correo}).`)
      if (filtro === c.id) setFiltro('')
      await cargar()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  function verHistorial(id: string) {
    setFiltro(id)
    historialRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const resumenDe = new Map((accesos?.resumen ?? []).map(r => [r.usuario, r]))
  const q = buscar.trim().toLowerCase()
  const visibles = cuentas.filter(c => !q || [c.nombre, c.correo, ...c.nits].some(x => x.toLowerCase().includes(q)))

  return (
    <section className="admin">
      <h1>Usuarios</h1>
      <p className="admin-sub">Solo los administradores crean cuentas. Cada cliente ve los despachos y la programación de sus NIT.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {aviso && <p className="admin-aviso" role="status">{aviso}</p>}
      {codigo && <PanelCodigo c={codigo} alCerrar={() => setCodigo(null)} />}

      <form className="admin-card admin-nueva" onSubmit={crear}>
        <h2>Nueva cuenta</h2>
        <label>Correo<input type="email" value={nueva.correo} onChange={e => setNueva({ ...nueva, correo: e.target.value })} required placeholder="compras@cliente.com" /></label>
        <label>Empresa<input value={nueva.nombre} onChange={e => setNueva({ ...nueva, nombre: e.target.value })} required placeholder="CEMENTOS ARGOS SA" /></label>
        <label>NIT (sin dígito de verificación; varios separados por coma){nueva.esAdmin && ' — opcional'}<input value={nueva.nits} onChange={e => setNueva({ ...nueva, nits: e.target.value })} required={!nueva.esAdmin} inputMode="numeric" placeholder="890100251" /></label>
        <label>Nombres en la programación (opcional, separados por |)<input value={nueva.programacion} onChange={e => setNueva({ ...nueva, programacion: e.target.value })} placeholder="Solo si el bot no los relacionó por NIT" /></label>
        <label className="admin-check"><input type="checkbox" checked={nueva.esAdmin} onChange={e => setNueva({ ...nueva, esAdmin: e.target.checked })} /> Administrador: ve todos los clientes y crea cuentas (entra con código de la app de autenticación)</label>
        <button className="btn-entrar" disabled={guardando}>{guardando ? <span className="spinner spinner-claro" /> : nueva.esAdmin ? 'Crear administrador' : 'Crear cuenta'}</button>
      </form>

      <div className="table-wrapper">
        <div className="table-header">
          <span className="table-title">Cuentas — empresa, acceso y uso</span>
          <div className="table-header-right">
            <span className="table-count">{cargando ? 'Cargando…' : `${visibles.length} de ${cuentas.length} cuentas`}</span>
            <input className="filtro-buscar acc-buscar" value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar empresa, correo o NIT" />
          </div>
        </div>
        {cargando ? <p className="vacio">Cargando…</p> : !visibles.length ? <p className="vacio">Ninguna cuenta coincide con la búsqueda.</p> : (
          <div className="table-scroll">
            <table className="table tabla-movil">
              <thead><tr><th>Empresa</th><th>Correo</th><th>NIT</th><th>Programación</th><th>Último acceso</th><th>Uso (30 días)</th><th>Estado</th><th /></tr></thead>
              <tbody>
                {visibles.map(c => editando === c.id ? (
                  <tr key={c.id}>
                    <td data-l="Empresa"><input value={edicion.nombre} onChange={e => setEdicion({ ...edicion, nombre: e.target.value })} /></td>
                    <td data-l="Correo">{c.correo}</td>
                    <td data-l="NIT"><input value={edicion.nits} onChange={e => setEdicion({ ...edicion, nits: e.target.value })} /></td>
                    <td data-l="Programación"><input value={edicion.programacion} onChange={e => setEdicion({ ...edicion, programacion: e.target.value })} /></td>
                    <td className="vacia" />
                    <td className="vacia" />
                    <td className="vacia" />
                    <td className="admin-acciones">
                      <button onClick={() => guardarEdicion(c.id)} disabled={guardando}>Guardar</button>
                      <button onClick={() => setEditando(null)}>Cancelar</button>
                    </td>
                  </tr>
                ) : (
                  <tr key={c.id} className={c.activo ? '' : 'inactiva'}>
                    <td className="tm-titulo"><span className="punto" style={{ background: c.activo ? 'var(--success)' : 'var(--text-tertiary)' }} /><strong>{c.nombre}</strong>{c.esAdmin && <span className="admin-chip" title={c.adminFijo ? 'Administrador fijo (PORTAL_ADMIN_EMAIL)' : undefined}>Admin{c.adminFijo ? ' fijo' : ''}</span>}{c.esAdmin && c.tieneCodigo === false && <span className="admin-chip admin-chip-alerta" title="Genérele el código con «Código nuevo»">Sin código</span>}</td>
                    <td data-l="Correo">{c.correo}</td>
                    <td data-l="NIT">{c.nits.join(', ') || '—'}</td>
                    <td data-l="Programación">{c.programacion.join(' | ') || '—'}</td>
                    <UltimoAcceso r={resumenDe.get(c.id)} />
                    <UsoMes r={resumenDe.get(c.id)} />
                    <td className="admin-dato" data-l="Estado">
                      {c.activo ? 'Activa' : 'Inactiva'}
                      <br /><small title={c.aceptacion ? `Versión ${c.aceptacion.version}` : ''}>
                        {c.aceptacion?.vigente ? `Aceptó términos ${fechaHora(c.aceptacion.en).slice(0, 10)}`
                          : c.aceptacion ? 'Falta aceptar la versión nueva' : 'No ha aceptado términos'}
                      </small>
                    </td>
                    <td className="admin-acciones">
                      <button onClick={() => { setEditando(c.id); setEdicion({ nombre: c.nombre, nits: c.nits.join(', '), programacion: c.programacion.join(' | ') }) }}>Editar</button>
                      <button onClick={() => verHistorial(c.id)}>Historial</button>
                      {c.activo && <button onClick={() => cerrarSesiones(c)}>Cerrar sesiones</button>}
                      {!c.esAdmin && c.activo && <button onClick={() => cambiarRol(c, 'dar')}>Hacer administrador</button>}
                      {c.esAdmin && <button onClick={() => cambiarRol(c, 'codigo')}>Código nuevo</button>}
                      {c.esAdmin && !c.adminFijo && c.id !== yo && <button onClick={() => cambiarRol(c, 'quitar')}>Quitar administrador</button>}
                      {!c.esAdmin && <button onClick={() => cambiarActivo(c)}>{c.activo ? 'Desactivar' : 'Activar'}</button>}
                      {!c.esAdmin && <button className="admin-borrar" onClick={() => borrar(c)}>Borrar</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div ref={historialRef} className="admin-accesos">
        <h1>Accesos</h1>
        <p className="admin-sub">Desde qué IP y cuándo entra cada cuenta, los intentos fallidos y lo que cambia el administrador. Se guarda un año.</p>
        {errorAccesos && <p className="error" role="alert">{errorAccesos}</p>}
        <AdminAccesos cuentas={cuentas} yo={yo} datos={accesos} filtro={filtro} setFiltro={setFiltro} />
      </div>
    </section>
  )
}

function UltimoAcceso({ r }: { r?: DatosAccesos['resumen'][number] }) {
  if (!r?.ultimo) return <td className="admin-dato" data-l="Último acceso">nunca</td>
  return (
    <td className="admin-dato" data-l="Último acceso" title={fechaHora(r.ultimo)}>
      <strong>{hace(r.ultimo)}</strong>
      <br /><small><code>{r.ultima_ip ?? '—'}</code>{lugar(r.ultima_ciudad, r.ultimo_pais) && ` · ${lugar(r.ultima_ciudad, r.ultimo_pais)}`}</small>
      {r.fallidos_24h > 0 && <><br /><small className="admin-alerta">{r.fallidos_24h} intentos fallidos en 24 h</small></>}
    </td>
  )
}

function UsoMes({ r }: { r?: DatosAccesos['resumen'][number] }) {
  if (!r) return <td className="admin-dato" data-l="Uso (30 días)">—</td>
  return (
    <td className="admin-dato" data-l="Uso (30 días)">
      <strong>{cadaCuanto(r.dias_activos_30d)}</strong>
      <br /><small>{r.entradas_30d} entradas · {r.dias_activos_30d} días · {r.ips_30d} IP{r.ips_30d === 1 ? '' : 's'}</small>
    </td>
  )
}

/** Código de la app de autenticación de un administrador: se muestra una sola vez (no se puede volver a ver). */
function PanelCodigo({ c, alCerrar }: { c: CodigoNuevo; alCerrar: () => void }) {
  const grupos = c.secreto.match(/.{1,4}/g)?.join(' ') ?? c.secreto
  return (
    <div className="admin-card admin-codigo" role="dialog" aria-label={`Código de ${c.correo}`}>
      <h2>Código de verificación de {c.correo}</h2>
      <p className="admin-sub">Se muestra <strong>una sola vez</strong>. La persona lo agrega en Google Authenticator, Microsoft Authenticator o Authy: escanea el QR, toca el enlace desde su celular o escribe la clave a mano. Compártalo solo con ella, en persona o por un canal privado.</p>
      <div className="admin-codigo-cuerpo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c.qr} alt="QR para la app de autenticación" width={180} height={180} />
        <div>
          <small>Clave de configuración (tipo: basada en tiempo)</small>
          <code className="admin-codigo-clave">{grupos}</code>
          <a href={c.enlace}>Abrir en la app de autenticación</a>
        </div>
      </div>
      <button className="btn-entrar" onClick={alCerrar}>Ya lo registró — cerrar</button>
    </div>
  )
}
