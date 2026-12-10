'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react'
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
  const [formulario, setFormulario] = useState<null | { modo: 'nueva' } | { modo: 'editar'; c: Cuenta }>(null)
  const [edicion, setEdicion] = useState({ nombre: '', nits: '', programacion: '' })
  const [buscar, setBuscar] = useState('')
  const [accesos, setAccesos] = useState<DatosAccesos | null>(null)
  const [errorAccesos, setErrorAccesos] = useState('')
  const [filtro, setFiltro] = useState('')
  // Contraseña temporal recién puesta: se muestra una sola vez para entregarla al cliente
  const [entrega, setEntrega] = useState<null | { nombre: string; correo: string; clave: string; nueva: boolean }>(null)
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
      const correo = nueva.correo.trim().toLowerCase()
      setFormulario(null)
      setAviso(`Cuenta creada para ${correo}.`)
      setEntrega({ nombre: nueva.nombre.trim(), correo, clave: j.claveTemporal, nueva: true })
      setNueva(vacia)
      await cargar()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setGuardando(false)
    }
  }

  async function guardarEdicion(e: FormEvent) {
    e.preventDefault()
    if (formulario?.modo !== 'editar') return
    setError('')
    setGuardando(true)
    try {
      await llamar('PATCH', { id: formulario.c.id, ...edicion })
      setFormulario(null)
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

  async function nuevaClave(c: Cuenta) {
    if (!confirm(`¿Poner una contraseña temporal nueva a ${c.nombre} (${c.correo})? La contraseña actual deja de servir y se cierran sus sesiones abiertas.`)) return
    setError('')
    setAviso('')
    try {
      const j = await llamar('PATCH', { id: c.id, nuevaClave: true })
      setEntrega({ nombre: c.nombre, correo: c.correo, clave: j.claveTemporal, nueva: false })
      await cargarAccesos()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function cambiarRol(c: Cuenta, accion: 'dar' | 'quitar') {
    const pregunta = accion === 'dar'
      ? `¿Hacer administrador a ${c.nombre} (${c.correo})? Podrá ver todos los clientes y crear, cambiar y borrar cuentas, incluso dar este rol a otros. Se cerrarán sus sesiones abiertas.`
      : `¿Quitar el rol de administrador a ${c.nombre}? Se cerrarán sus sesiones; si no tiene NIT, no podrá entrar.`
    if (!confirm(pregunta)) return
    setError('')
    setAviso('')
    try {
      await llamar('PATCH', { id: c.id, admin: accion === 'dar' })
      setAviso(accion === 'dar' ? `${c.nombre} ahora es administrador.` : `${c.nombre} ya no es administrador.`)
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
      <div className="admin-titulo">
        <div>
          <h1>Usuarios</h1>
          <p className="admin-sub">Solo los administradores crean cuentas. Cada cliente ve los despachos y la programación de sus NIT.</p>
        </div>
        <button className="btn-entrar admin-btn-nueva" onClick={() => { setError(''); setFormulario({ modo: 'nueva' }) }}>+ Nueva cuenta</button>
      </div>
      {error && !formulario && <p className="error" role="alert">{error}</p>}
      {aviso && <p className="admin-aviso" role="status">{aviso}</p>}

      {entrega && <ClaveEntregada {...entrega} alCerrar={() => setEntrega(null)} />}

      {formulario && (
        <FormCuenta
          modo={formulario.modo}
          correo={formulario.modo === 'editar' ? formulario.c.correo : undefined}
          esAdmin={formulario.modo === 'editar' ? formulario.c.esAdmin : nueva.esAdmin}
          valores={formulario.modo === 'editar' ? { ...edicion, correo: formulario.c.correo, esAdmin: formulario.c.esAdmin } : nueva}
          alCambiar={v => formulario.modo === 'editar' ? setEdicion({ nombre: v.nombre, nits: v.nits, programacion: v.programacion }) : setNueva(v)}
          alEnviar={formulario.modo === 'editar' ? guardarEdicion : crear}
          alCerrar={() => { setFormulario(null); setError('') }}
          guardando={guardando}
          error={error}
        />
      )}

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
            <table className="table tabla-movil admin-tabla">
              <thead><tr><th>Cuenta</th><th>NIT y programación</th><th>Último acceso</th><th>Uso (30 días)</th><th>Estado</th><th /></tr></thead>
              <tbody>
                {visibles.map(c => (
                  <tr key={c.id} className={c.activo ? '' : 'inactiva'}>
                    <td className="tm-titulo">
                      <span className="punto" style={{ background: c.activo ? 'var(--success)' : 'var(--text-tertiary)' }} /><strong>{c.nombre}</strong>
                      {c.esAdmin && <span className="admin-chip" title={c.adminFijo ? 'Administrador fijo (PORTAL_ADMIN_EMAIL)' : undefined}>Admin{c.adminFijo ? ' fijo' : ''}</span>}
                      <br /><small className="admin-correo">{c.correo}</small>
                    </td>
                    <td className="admin-dato" data-l="NIT">
                      {c.nits.join(', ') || (c.esAdmin ? 'Todos los clientes' : '—')}
                      {c.programacion.length > 0 && <><br /><small title="Nombres extra en la programación de Zoho">+ {c.programacion.join(' | ')}</small></>}
                    </td>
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
                      <details className="admin-menu">
                        <summary>Acciones</summary>
                        <div className="admin-menu-lista" onClick={cerrarMenu}>
                          <button onClick={() => { setError(''); setEdicion({ nombre: c.nombre, nits: c.nits.join(', '), programacion: c.programacion.join(' | ') }); setFormulario({ modo: 'editar', c }) }}>Editar</button>
                          <button onClick={() => verHistorial(c.id)}>Ver historial</button>
                          {c.activo && c.id !== yo && <button onClick={() => nuevaClave(c)}>Nueva contraseña temporal</button>}
                          {c.activo && <button onClick={() => cerrarSesiones(c)}>Cerrar sesiones</button>}
                          {!c.esAdmin && c.activo && <button onClick={() => cambiarRol(c, 'dar')}>Hacer administrador</button>}
                          {c.esAdmin && !c.adminFijo && c.id !== yo && <button onClick={() => cambiarRol(c, 'quitar')}>Quitar administrador</button>}
                          {!c.esAdmin && <button onClick={() => cambiarActivo(c)}>{c.activo ? 'Desactivar' : 'Activar'}</button>}
                          {!c.esAdmin && <button className="admin-borrar" onClick={() => borrar(c)}>Borrar</button>}
                        </div>
                      </details>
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

/** Cierra el menú «Acciones» al elegir una opción */
function cerrarMenu(e: MouseEvent<HTMLElement>) {
  if ((e.target as HTMLElement).closest('button')) e.currentTarget.closest('details')?.removeAttribute('open')
}

type Valores = { correo: string; nombre: string; nits: string; programacion: string; esAdmin: boolean }

/**
 * Contraseña temporal recién puesta, en una ventana. Se muestra una sola vez: el portal no la guarda a la vista.
 * Al entrar con ella, el portal obliga a cambiarla por una propia.
 */
function ClaveEntregada({ nombre, correo, clave, nueva, alCerrar }: { nombre: string; correo: string; clave: string; nueva: boolean; alCerrar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [copiado, setCopiado] = useState<'' | 'clave' | 'mensaje'>('')
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  // Mensaje listo para pegar en WhatsApp o en un correo
  const mensaje = [
    nueva ? `Hola, ya tiene acceso al Portal de despachos de Gravicon (${nombre}).` : `Hola, esta es su contraseña temporal nueva del Portal de despachos de Gravicon.`,
    '',
    `Entre a: ${typeof window === 'undefined' ? '' : window.location.origin}/login`,
    `Correo: ${correo}`,
    `Contraseña temporal: ${clave}`,
    '',
    'Al entrar, el portal le pide crear su propia contraseña.',
  ].join('\n')
  async function copiar(que: 'clave' | 'mensaje') {
    try {
      await navigator.clipboard.writeText(que === 'clave' ? clave : mensaje)
      setCopiado(que)
    } catch {
      setCopiado('')
    }
  }
  return (
    <dialog ref={ref} className="fc" onClose={alCerrar} onCancel={alCerrar}>
      <div className="fc-form">
        <header className="fc-cab">
          <div>
            <h2>{nueva ? 'Cuenta creada' : 'Contraseña temporal nueva'}</h2>
            <p>{nombre} · {correo}</p>
          </div>
          <button type="button" className="fc-x" aria-label="Cerrar" onClick={alCerrar}>✕</button>
        </header>
        <div className="fc-campo">
          <span>Contraseña temporal</span>
          <div className="clave-temporal">
            <code>{clave}</code>
            <button type="button" className="fc-cancelar" onClick={() => copiar('clave')}>{copiado === 'clave' ? '✓ Copiada' : 'Copiar'}</button>
          </div>
          <small>Envíela en privado. Solo se muestra esta vez; al entrar, el cliente crea la suya.</small>
        </div>
        <footer className="fc-pie">
          <button type="button" className="fc-cancelar" onClick={() => copiar('mensaje')}>{copiado === 'mensaje' ? '✓ Mensaje copiado' : 'Copiar mensaje para el cliente'}</button>
          <button type="button" className="btn-entrar" onClick={alCerrar}>Listo</button>
        </footer>
      </div>
    </dialog>
  )
}

/** Formulario de cuenta (crear o editar), en una ventana. Cada campo explica para qué sirve. */
function FormCuenta({ modo, correo, valores, esAdmin, alCambiar, alEnviar, alCerrar, guardando, error }: {
  modo: 'nueva' | 'editar'; correo?: string; valores: Valores; esAdmin: boolean
  alCambiar: (v: Valores) => void; alEnviar: (e: FormEvent) => void; alCerrar: () => void; guardando: boolean; error: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  const v = valores
  const poner = (cambio: Partial<Valores>) => alCambiar({ ...v, ...cambio })
  return (
    <dialog ref={ref} className="fc" onClose={alCerrar} onCancel={alCerrar}>
      <form onSubmit={alEnviar} className="fc-form">
        <header className="fc-cab">
          <div>
            <h2>{modo === 'nueva' ? 'Nueva cuenta' : 'Editar cuenta'}</h2>
            <p>{modo === 'nueva' ? 'Al crearla, el portal le da una contraseña temporal.' : correo}</p>
          </div>
          <button type="button" className="fc-x" aria-label="Cerrar" onClick={alCerrar}>✕</button>
        </header>

        {error && <p className="error" role="alert">{error}</p>}

        {modo === 'nueva' && (
          <fieldset className="fc-tipo">
            <legend>Tipo de cuenta</legend>
            <label className={!v.esAdmin ? 'sel' : ''}>
              <input type="radio" name="tipo" checked={!v.esAdmin} onChange={() => poner({ esAdmin: false })} />
              <span><strong>Cliente</strong><small>Ve solo los despachos y la programación de sus NIT.</small></span>
            </label>
            <label className={v.esAdmin ? 'sel' : ''}>
              <input type="radio" name="tipo" checked={v.esAdmin} onChange={() => poner({ esAdmin: true })} />
              <span><strong>Administrador</strong><small>Ve todos los clientes y crea cuentas.</small></span>
            </label>
          </fieldset>
        )}

        {modo === 'nueva' && (
          <label className="fc-campo">
            <span>Correo de acceso</span>
            <input type="email" value={v.correo} onChange={e => poner({ correo: e.target.value })} required placeholder="compras@cliente.com" autoComplete="off" />
          </label>
        )}

        <label className="fc-campo">
          <span>{esAdmin ? 'Nombre' : 'Empresa'}</span>
          <input value={v.nombre} onChange={e => poner({ nombre: e.target.value })} required placeholder={esAdmin ? 'Jaime Cortés' : 'CEMENTOS ARGOS SA'} />
        </label>

        <label className="fc-campo">
          <span>NIT {esAdmin && <em>(opcional)</em>}</span>
          <input value={v.nits} onChange={e => poner({ nits: e.target.value })} required={!esAdmin} inputMode="numeric" placeholder="890100251" />
          <small>{esAdmin ? 'Solo si quiere ver una empresa por defecto.' : 'Sin dígito de verificación. Varios: sepárelos con coma.'}</small>
        </label>

        {!esAdmin && (
          <label className="fc-campo">
            <span>Nombres en la programación <em>(opcional)</em></span>
            <input value={v.programacion} onChange={e => poner({ programacion: e.target.value })} placeholder="CONCRETOS ARGOS | OBRA CALLE 80" />
            <small>Solo si en Zoho el cliente u obra sale con otro nombre. Varios: sepárelos con |.</small>
          </label>
        )}

        <footer className="fc-pie">
          <button type="button" className="fc-cancelar" onClick={alCerrar}>Cancelar</button>
          <button className="btn-entrar" disabled={guardando}>{guardando ? <span className="spinner spinner-claro" />
            : modo === 'editar' ? 'Guardar cambios' : v.esAdmin ? 'Crear administrador' : 'Crear cuenta'}</button>
        </footer>
      </form>
    </dialog>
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
