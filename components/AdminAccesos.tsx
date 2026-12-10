'use client'

import { useEffect, useState } from 'react'
import {
  EVENTO_ALERTA, NOMBRE_EVENTO, fechaHora, hace, lugar, navegadorCorto,
  type AlertaIp, type EventoAcceso, type Resumen,
} from '@/lib/cliente/accesos'

export interface DatosAccesos {
  resumen: Resumen[]
  eventos: EventoAcceso[]
  alertas: AlertaIp[]
}

interface CuentaCorta {
  id: string
  nombre: string
  correo: string
  esAdmin: boolean
}

// Color del punto de cada evento (misma convención de los puntos de planta y material del portal)
const COLOR_EVENTO: Record<string, string> = {
  entrada: 'var(--success)',
  salida: 'var(--text-tertiary)',
  fallido: 'var(--danger)',
  codigo_fallido: 'var(--danger)',
  limite: 'var(--danger)',
  clave_cambiada: 'var(--warning, #ff9f0a)',
  admin: 'var(--accent)',
}

/** Configuración → Accesos: su ingreso anterior, intentos fallidos por IP y el historial de entradas. */
export default function AdminAccesos({ cuentas, yo, datos, filtro, setFiltro }: {
  cuentas: CuentaCorta[]
  yo: string
  datos: DatosAccesos | null
  filtro: string
  setFiltro: (id: string) => void
}) {
  const [historial, setHistorial] = useState<EventoAcceso[] | null>(null)
  const [error, setError] = useState('')
  const porId = new Map(cuentas.map(c => [c.id, c]))

  // Historial de una sola cuenta (la lista general trae solo los 300 últimos eventos de todas)
  useEffect(() => {
    if (!filtro) { setHistorial(null); return }
    let vivo = true
    setHistorial(null)
    fetch(`/api/admin/accesos?usuario=${encodeURIComponent(filtro)}`)
      .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? 'No se pudo leer'); return j })
      .then(j => { if (vivo) { setHistorial(j.eventos); setError('') } })
      .catch(e => { if (vivo) setError((e as Error).message) })
    return () => { vivo = false }
  }, [filtro])

  if (!datos) return <p className="vacio">Cargando accesos…</p>
  // Aviso del ingreso anterior del administrador en sesión (puede haber varios administradores)
  const mio = yo ? datos.resumen.find(r => r.usuario === yo) : undefined
  const cargandoHistorial = !!filtro && !historial
  const eventos = filtro ? historial ?? [] : datos.eventos
  const nombre = (id: string | null) => (id && porId.get(id)?.nombre) || (id ? 'Cuenta borrada' : 'Correo no registrado')

  return (
    <>
      {mio?.entrada_anterior && (
        <div className="acc-ingreso" role="status">
          <span className="punto" style={{ background: 'var(--accent)' }} />
          <span>
            Su ingreso anterior fue <strong>{hace(mio.entrada_anterior)}</strong> ({fechaHora(mio.entrada_anterior)}) desde la IP{' '}
            <code>{mio.ip_anterior ?? '—'}</code>. Si no fue usted, pida a otro administrador una contraseña temporal nueva.
          </span>
        </div>
      )}

      <div className="table-wrapper">
        <div className="table-header">
          <span className="table-title">Intentos fallidos — últimas 24 horas</span>
          <div className="table-header-right">
            <span className={`table-count ${datos.alertas.length ? 'acc-count-alerta' : ''}`}>
              {datos.alertas.length ? `${datos.alertas.reduce((s, a) => s + a.intentos, 0)} intentos · ${datos.alertas.length} IP` : 'Sin intentos'}
            </span>
          </div>
        </div>
        {datos.alertas.length === 0 ? <p className="vacio">Nadie ha probado contraseñas en las últimas 24 horas.</p> : (
          <div className="table-scroll">
            <table className="table tabla-movil">
              <thead><tr><th>IP</th><th>Lugar</th><th className="r">Intentos</th><th>Cuentas atacadas</th><th>Último</th></tr></thead>
              <tbody>
                {datos.alertas.map(a => (
                  <tr key={a.ip}>
                    <td className="tm-titulo"><span className="punto" style={{ background: a.intentos >= 10 ? 'var(--danger)' : 'var(--warning, #ff9f0a)' }} /><code>{a.ip}</code></td>
                    <td data-l="Lugar">{a.lugar || '—'}</td>
                    <td className="r" data-l="Intentos"><strong>{a.intentos}</strong></td>
                    <td data-l="Cuentas atacadas">{a.cuentas.length ? a.cuentas.map(nombre).join(', ') : 'Correos no registrados'}</td>
                    <td data-l="Último" title={fechaHora(a.ultimo)}>{hace(a.ultimo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="table-wrapper">
        <div className="table-header">
          <span className="table-title">{filtro ? `Historial — ${nombre(filtro)}` : 'Actividad reciente — entradas, salidas y cambios'}</span>
          <div className="table-header-right">
            <span className="table-count">{cargandoHistorial ? 'Cargando…' : `${eventos.length} eventos`}</span>
            <select className="filtro-buscar acc-select" value={filtro} onChange={e => setFiltro(e.target.value)} aria-label="Ver una cuenta">
              <option value="">Todas las cuentas</option>
              {cuentas.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
            {filtro && <button className="action-btn" onClick={() => setFiltro('')}>Ver todas</button>}
          </div>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {cargandoHistorial ? <p className="vacio">Cargando historial…</p> : eventos.length === 0 ? <p className="vacio">Sin eventos registrados.</p> : (
          <div className="table-scroll">
            <table className="table tabla-movil">
              <thead><tr><th>Fecha</th><th>Cuenta</th><th>Qué pasó</th><th>IP</th><th>Lugar</th><th>Navegador</th></tr></thead>
              <tbody>
                {eventos.map(e => (
                  <tr key={e.id} className={EVENTO_ALERTA.has(e.evento) ? 'acc-alerta' : ''}>
                    <td className="tm-titulo" title={hace(e.en)}>{fechaHora(e.en)} <span className="acc-sub">· {hace(e.en)}</span></td>
                    <td data-l="Cuenta"><strong>{nombre(e.usuario)}</strong></td>
                    <td data-l="Qué pasó">
                      <span className="punto" style={{ background: COLOR_EVENTO[e.evento] ?? 'var(--text-tertiary)' }} />
                      {NOMBRE_EVENTO[e.evento] ?? e.evento}
                      {e.detalle && <span className="acc-sub"> · {e.detalle}</span>}
                    </td>
                    <td data-l="IP"><code>{e.ip ?? '—'}</code></td>
                    <td data-l="Lugar">{lugar(e.ciudad, e.pais) || '—'}</td>
                    <td data-l="Navegador" title={e.navegador ?? ''}>{navegadorCorto(e.navegador)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
