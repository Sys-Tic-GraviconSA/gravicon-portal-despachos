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

/** Configuración → Accesos: su ingreso anterior, intentos fallidos por IP y el historial de entradas. */
export default function AdminAccesos({ cuentas, datos, filtro, setFiltro }: {
  cuentas: CuentaCorta[]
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
    fetch(`/api/admin/accesos?usuario=${encodeURIComponent(filtro)}`)
      .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? 'No se pudo leer'); return j })
      .then(j => { if (vivo) { setHistorial(j.eventos); setError('') } })
      .catch(e => { if (vivo) setError((e as Error).message) })
    return () => { vivo = false }
  }, [filtro])

  if (!datos) return null
  const admin = cuentas.find(c => c.esAdmin)
  const mio = admin && datos.resumen.find(r => r.usuario === admin.id)
  const eventos = filtro ? historial ?? [] : datos.eventos
  const nombre = (id: string | null) => (id && porId.get(id)?.nombre) || (id ? 'Cuenta borrada' : 'Correo no registrado')

  return (
    <>
      {mio?.entrada_anterior && (
        <p className="admin-aviso admin-ingreso" role="status">
          Su ingreso anterior: {hace(mio.entrada_anterior)} ({fechaHora(mio.entrada_anterior)}) desde la IP <code>{mio.ip_anterior ?? '—'}</code>.
          {' '}Si no fue usted, cambie su contraseña y su código de autenticación.
        </p>
      )}

      <div className="admin-card">
        <h2>Intentos fallidos · últimas 24 horas</h2>
        {datos.alertas.length === 0 ? <p className="admin-sub admin-sub-plano">Ninguno. Nadie ha probado contraseñas.</p> : (
          <div className="admin-tabla-caja">
            <table className="admin-tabla">
              <thead><tr><th>IP</th><th>Lugar</th><th>Intentos</th><th>Cuentas atacadas</th><th>Último</th></tr></thead>
              <tbody>
                {datos.alertas.map(a => (
                  <tr key={a.ip} className={a.intentos >= 10 ? 'alerta' : ''}>
                    <td><code>{a.ip}</code></td>
                    <td>{a.lugar || '—'}</td>
                    <td><strong>{a.intentos}</strong></td>
                    <td>{a.cuentas.length ? a.cuentas.map(nombre).join(', ') : 'correos no registrados'}</td>
                    <td title={fechaHora(a.ultimo)}>{hace(a.ultimo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="admin-card">
        <div className="admin-lista-top">
          <h2>{filtro ? `Historial de ${nombre(filtro)}` : 'Actividad reciente'}</h2>
          <select className="admin-buscar" value={filtro} onChange={e => setFiltro(e.target.value)} aria-label="Ver una cuenta">
            <option value="">Todas las cuentas</option>
            {cuentas.map(c => <option key={c.id} value={c.id}>{c.nombre} · {c.correo}</option>)}
          </select>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {eventos.length === 0 ? <p className="admin-sub admin-sub-plano">{filtro && !historial ? 'Cargando…' : 'Sin eventos registrados.'}</p> : (
          <div className="admin-tabla-caja">
            <table className="admin-tabla">
              <thead><tr><th>Cuándo</th><th>Cuenta</th><th>Qué pasó</th><th>IP</th><th>Lugar</th><th>Navegador</th></tr></thead>
              <tbody>
                {eventos.map(e => (
                  <tr key={e.id} className={EVENTO_ALERTA.has(e.evento) ? 'alerta' : ''}>
                    <td title={fechaHora(e.en)}>{fechaHora(e.en)}<br /><small>{hace(e.en)}</small></td>
                    <td>{nombre(e.usuario)}</td>
                    <td>{NOMBRE_EVENTO[e.evento] ?? e.evento}{e.detalle && <><br /><small>{e.detalle}</small></>}</td>
                    <td><code>{e.ip ?? '—'}</code></td>
                    <td>{lugar(e.ciudad, e.pais) || '—'}</td>
                    <td title={e.navegador ?? ''}>{navegadorCorto(e.navegador)}</td>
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
