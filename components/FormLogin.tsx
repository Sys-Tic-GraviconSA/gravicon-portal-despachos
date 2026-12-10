'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import PieAuth from './PieAuth'
import { BotonTema, useTema } from './Tema'
import { SOPORTE } from '@/lib/politicas'
import { errorClave, requisitosClave } from '@/lib/claves'

const VIDEOS = {
  oscuro: { src: '/video/portal-despachos.mp4', poster: '/video/portal-despachos.jpg' },
  claro: { src: '/video/portal-despachos-claro.mp4', poster: '/video/portal-despachos-claro.jpg' },
}

/** Video de fondo: silenciado, en bucle; si el navegador lo pausa (pestaña oculta) lo vuelve a arrancar */
function VideoFondo() {
  const { tema } = useTema()
  const ref = useRef<HTMLVideoElement>(null)
  const v = VIDEOS[tema]
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const reproducir = () => { if (el.paused && document.visibilityState === 'visible') el.play().catch(() => {}) }
    el.muted = true
    el.addEventListener('canplay', reproducir)
    el.addEventListener('pause', reproducir)
    document.addEventListener('visibilitychange', reproducir)
    window.addEventListener('touchstart', reproducir, { once: true, passive: true })
    reproducir()
    return () => {
      el.removeEventListener('canplay', reproducir)
      el.removeEventListener('pause', reproducir)
      document.removeEventListener('visibilitychange', reproducir)
      window.removeEventListener('touchstart', reproducir)
    }
  }, [v.src])
  return (
    <video key={v.src} ref={ref} className="video-fondo" autoPlay muted loop playsInline preload="auto"
      poster={v.poster} aria-hidden="true" disablePictureInPicture>
      <source src={v.src} type="video/mp4" />
    </video>
  )
}

// Lo que responde el servidor al detectar la temporal: el título y la explicación ya lo dicen, no se muestra como error
const MSJ_TEMPORAL = 'Su contraseña es temporal. Cree una contraseña nueva para continuar.'

export default function FormLogin() {
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [ver, setVer] = useState(false)
  // Contraseña temporal: el servidor pide una nueva antes de abrir la sesión
  const [pideNueva, setPideNueva] = useState(false)
  const [nueva, setNueva] = useState('')
  const [nueva2, setNueva2] = useState('')

  async function entrar(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (pideNueva && nueva !== nueva2) { setError('Las dos contraseñas nuevas no coinciden'); return }
    setEnviando(true)
    try {
      const r = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo: correo.trim(), clave, ...(pideNueva ? { nueva } : {}) }),
      })
      const cuerpo = await r.json().catch(() => ({}))
      if (!r.ok) {
        if (cuerpo.pideNueva) setPideNueva(true)
        throw new Error(cuerpo.error ?? 'No se pudo entrar')
      }
      setClave(''); setNueva(''); setNueva2('')
      // Carga completa (no navegación interna): el marco del portal se arma de nuevo con la sesión recién abierta
      window.location.replace(['/configuracion', '/aceptar'].includes(cuerpo.destino) ? cuerpo.destino : '/graficas')
    } catch (err) {
      setError((err as Error).message)
      setEnviando(false)
    }
  }

  return (
    <main className="auth-fondo">
      <div className={`auth-tarjeta ${pideNueva ? 'auth-compacta' : ''}`}>
        <aside className="auth-arte" aria-hidden="true">
          <div className="auth-luces" />
          <div className="auth-marco"><VideoFondo /></div>
          <div className="auth-frase">
            <p>Sus despachos,</p>
            <p>en tiempo real.</p>
            <span>Cada viaje, cada remisión y sus cifras del mes, en un solo lugar.</span>
          </div>
        </aside>

        <section className="auth-panel">
          <header className="auth-top">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-azul-informe.png" alt="Gravicon" className="logo-auth" width={120} height={55} />
            <BotonTema />
          </header>

          <form className="auth-form" onSubmit={entrar}>
            <h1>{pideNueva ? 'Cree su contraseña' : 'Bienvenido'}<span className="auth-punto">.</span></h1>
            <p className="auth-sub">{pideNueva
              ? <>Primer ingreso de <strong>{correo.trim()}</strong>. Elija la contraseña que usará desde ahora.</>
              : 'Ingrese para ver los despachos de su empresa, al día y en un solo lugar.'}</p>
            {error && !pideNueva && <p className="error" role="alert">{error}</p>}
            {error && pideNueva && error !== MSJ_TEMPORAL && <p className="error" role="alert">{error}</p>}

            <label className="campo-grupo" hidden={pideNueva}>
              <span className="campo-label">Correo</span>
              <span className="campo-caja">
                <svg className="campo-icono" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></svg>
                <input type="email" value={correo} onChange={e => setCorreo(e.target.value)} autoFocus name="email"
                  autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="correo@empresa.com" required disabled={enviando} />
              </span>
            </label>

            <label className="campo-grupo" hidden={pideNueva}>
              <span className="campo-label">Contraseña</span>
              <span className="campo-caja">
                <svg className="campo-icono" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                <input type={ver ? 'text' : 'password'} value={clave} onChange={e => setClave(e.target.value)} name="password"
                  autoComplete="current-password" placeholder="Su contraseña" required disabled={enviando} />
                <button type="button" className="campo-ojo" onClick={() => setVer(v => !v)} aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'} title={ver ? 'Ocultar' : 'Mostrar'}>
                  {ver ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" /><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" /><line x1="1" y1="1" x2="23" y2="23" /></svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
                  )}
                </button>
              </span>
            </label>

            {pideNueva && (
              <>
                <label className="campo-grupo">
                  <span className="campo-label">Contraseña nueva</span>
                  <span className="campo-caja">
                    <svg className="campo-icono" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                    <input type={ver ? 'text' : 'password'} value={nueva} onChange={e => setNueva(e.target.value)} name="new-password"
                      autoComplete="new-password"
                      minLength={12} maxLength={72} autoFocus required disabled={enviando} />
                    <button type="button" className="campo-ojo" onClick={() => setVer(v => !v)} aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'} title={ver ? 'Ocultar' : 'Mostrar'}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />{ver && <line x1="1" y1="1" x2="23" y2="23" />}</svg>
                    </button>
                  </span>
                </label>
                <ul className="clave-requisitos" aria-live="polite">
                  {requisitosClave(nueva).map(r => (
                    <li key={r.texto} className={r.ok ? 'ok' : ''}><span aria-hidden="true">{r.ok ? '✓' : '○'}</span> {r.texto}</li>
                  ))}
                </ul>
                {nueva && requisitosClave(nueva).every(r => r.ok) && errorClave(nueva, correo.trim()) &&
                  <p className="clave-aviso">{errorClave(nueva, correo.trim())}</p>}
                <label className="campo-grupo">
                  <span className="campo-label">Repita la contraseña nueva</span>
                  <span className="campo-caja">
                    <svg className="campo-icono" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                    <input type={ver ? 'text' : 'password'} value={nueva2} onChange={e => setNueva2(e.target.value)} name="new-password-2"
                      autoComplete="new-password" minLength={12} maxLength={72} required disabled={enviando} />
                  </span>
                </label>
                {nueva2 && <p className={`clave-coincide ${nueva === nueva2 ? 'ok' : ''}`}>{nueva === nueva2 ? '✓ Las dos coinciden' : 'Todavía no coinciden'}</p>}
              </>
            )}

            <button className="btn-entrar" disabled={enviando || !correo || !clave || (pideNueva && (!!errorClave(nueva, correo.trim()) || nueva !== nueva2))}>
              {enviando ? <span className="spinner spinner-claro" /> : <>
                {pideNueva ? 'Guardar y entrar' : 'Iniciar sesión'}
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
              </>}
            </button>

            <p className="auth-linea" hidden={pideNueva}>
              ¿Olvidó su contraseña o quiere cambiarla? Escriba a soporte:{' '}
              <a href={`mailto:${SOPORTE}`}>{SOPORTE}</a>
              <span aria-hidden="true">·</span>
              ¿Sin cuenta? Pídala a su asesor
            </p>
          </form>

          <PieAuth />
        </section>
      </div>
    </main>
  )
}
