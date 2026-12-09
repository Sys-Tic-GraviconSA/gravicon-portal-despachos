'use client'

import { useState, type FormEvent } from 'react'

/** Casilla de aceptación expresa (no viene marcada) y botón para seguir; o salir sin aceptar. */
export default function FormAceptar({ version }: { version: string }) {
  const [acepto, setAcepto] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      const r = await fetch('/api/aceptar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acepto, version }) })
      const j = await r.json().catch(() => ({}))
      if (r.status === 401) { window.location.replace('/login'); return }
      if (!r.ok) throw new Error(j.error ?? 'No se pudo guardar')
      window.location.replace(j.destino ?? '/graficas')
    } catch (err) {
      setError((err as Error).message)
      setEnviando(false)
    }
  }

  async function salir() {
    await fetch('/api/logout', { method: 'POST' }).catch(() => {})
    window.location.replace('/login')
  }

  return (
    <form className="politicas-form" onSubmit={enviar}>
      <label className="politicas-check">
        <input type="checkbox" checked={acepto} onChange={e => setAcepto(e.target.checked)} />
        <span>Leí y acepto los Términos de uso, y autorizo a Gravicon S.A. a tratar mis datos personales (incluidos la IP y
          el registro de mis accesos) para las finalidades del Aviso de privacidad y de su Política de Tratamiento de Datos.</span>
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="politicas-botones">
        <button type="button" className="politicas-salir" onClick={salir} disabled={enviando}>No acepto · Salir</button>
        <button className="btn-entrar" disabled={!acepto || enviando}>{enviando ? <span className="spinner spinner-claro" /> : 'Aceptar y continuar'}</button>
      </div>
    </form>
  )
}
