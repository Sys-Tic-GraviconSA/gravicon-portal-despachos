'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { BotonTema } from './Tema'

type Paso = 'correo' | 'codigo' | 'listo'

async function enviar(ruta: string, cuerpo: unknown) {
  const r = await fetch(ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error ?? 'No se pudo completar. Intente de nuevo.')
  return j
}

/** Crear o cambiar la contraseña con un código de un solo uso enviado al correo de la cuenta. */
export default function FormClave({ correoInicial }: { correoInicial: string }) {
  const [paso, setPaso] = useState<Paso>('correo')
  const [correo, setCorreo] = useState(correoInicial)
  const [codigo, setCodigo] = useState('')
  const [clave, setClave] = useState('')
  const [clave2, setClave2] = useState('')
  const [ver, setVer] = useState(false)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function pedirCodigo(e?: FormEvent) {
    e?.preventDefault()
    setError('')
    setAviso('')
    setEnviando(true)
    try {
      await enviar('/api/clave/codigo', { correo: correo.trim() })
      setPaso('codigo')
      setAviso(`Si ${correo.trim()} tiene cuenta, le llegó un código de 6 dígitos. Revise también la carpeta de spam.`)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  async function cambiar(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (clave !== clave2) return setError('Las dos contraseñas no coinciden')
    setEnviando(true)
    try {
      await enviar('/api/clave/cambiar', { correo: correo.trim(), codigo, clave })
      setClave('')
      setClave2('')
      setPaso('listo')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="auth-fondo">
      <div className="auth-tarjeta">
        <aside className="auth-arte" aria-hidden="true">
          <div className="auth-luces" />
          <div className="auth-frase">
            <p>Su cuenta,</p>
            <p>siempre segura.</p>
            <span>El código llega solo a su correo y sirve una sola vez.</span>
          </div>
        </aside>

        <section className="auth-panel">
          <header className="auth-top">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-azul-informe.png" alt="Gravicon" className="logo-auth" width={120} height={55} />
            <BotonTema />
          </header>

          {paso === 'correo' && (
            <form className="auth-form" onSubmit={pedirCodigo}>
              <h1>Contraseña<span className="auth-punto">.</span></h1>
              <p className="auth-sub">Escriba el correo de su cuenta. Le enviaremos un código para crear o cambiar la contraseña.</p>
              {error && <p className="error" role="alert">{error}</p>}
              <label className="campo-grupo">
                <span className="campo-label">Correo</span>
                <span className="campo-caja">
                  <svg className="campo-icono" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></svg>
                  <input type="email" value={correo} onChange={e => setCorreo(e.target.value)} autoFocus name="email"
                    autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="correo@empresa.com" required disabled={enviando} />
                </span>
              </label>
              <button className="btn-entrar" disabled={enviando || !correo.trim()}>
                {enviando ? <span className="spinner spinner-claro" /> : 'Enviarme el código'}
              </button>
              <Link href="/login" className="auth-enlace">Volver a iniciar sesión</Link>
            </form>
          )}

          {paso === 'codigo' && (
            <form className="auth-form" onSubmit={cambiar}>
              <h1>Código<span className="auth-punto">.</span></h1>
              {aviso && <p className="auth-sub">{aviso}</p>}
              {error && <p className="error" role="alert">{error}</p>}
              <label className="campo-grupo">
                <span className="campo-label">Código del correo</span>
                <span className="campo-caja">
                  <svg className="campo-icono" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>
                  <input value={codigo} onChange={e => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 10))} autoFocus name="one-time-code"
                    autoComplete="one-time-code" inputMode="numeric" placeholder="123456" required disabled={enviando} />
                </span>
              </label>
              <label className="campo-grupo">
                <span className="campo-label">Contraseña nueva</span>
                <span className="campo-caja">
                  <svg className="campo-icono" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                  <input type={ver ? 'text' : 'password'} value={clave} onChange={e => setClave(e.target.value)} name="new-password"
                    autoComplete="new-password" placeholder="Mínimo 12: mayúsculas, minúsculas, números y símbolo" required minLength={12} maxLength={72} disabled={enviando} />
                  <button type="button" className="campo-ojo" onClick={() => setVer(v => !v)} aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
                  </button>
                </span>
              </label>
              <label className="campo-grupo">
                <span className="campo-label">Repita la contraseña</span>
                <span className="campo-caja">
                  <svg className="campo-icono" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                  <input type={ver ? 'text' : 'password'} value={clave2} onChange={e => setClave2(e.target.value)} name="confirm-password"
                    autoComplete="new-password" required disabled={enviando} />
                </span>
              </label>
              <button className="btn-entrar" disabled={enviando || codigo.length < 6 || !clave || !clave2}>
                {enviando ? <span className="spinner spinner-claro" /> : 'Guardar contraseña'}
              </button>
              <button type="button" className="auth-enlace" onClick={() => pedirCodigo()} disabled={enviando}>
                No me llegó: enviar otro código
              </button>
            </form>
          )}

          {paso === 'listo' && (
            <div className="auth-form">
              <h1>Listo<span className="auth-punto">.</span></h1>
              <p className="auth-sub">Su contraseña quedó guardada. Ya puede iniciar sesión con ella.</p>
              <Link href="/login" className="btn-entrar">Iniciar sesión</Link>
            </div>
          )}

          <footer className="auth-pie">
            <span>Gravas, Agregados y Concretos S.A. © 2026</span>
            <span className="auth-seguro">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><polyline points="9 12 11 14 15 10" /></svg>
              Conexión cifrada
            </span>
          </footer>
        </section>
      </div>
    </main>
  )
}
