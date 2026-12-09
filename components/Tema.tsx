'use client'

import { useCallback, useEffect, useState } from 'react'

export type Tema = 'claro' | 'oscuro'
const CLAVE = 'pcd-tema'

/** Tema actual (data-theme en <html>, lo fija el script del layout antes de pintar) */
export function useTema() {
  const [tema, setTema] = useState<Tema>('claro')
  useEffect(() => {
    const leer = () => setTema(document.documentElement.dataset.theme === 'dark' ? 'oscuro' : 'claro')
    leer()
    const obs = new MutationObserver(leer)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => obs.disconnect()
  }, [])
  const alternar = useCallback(() => {
    const nuevo = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = nuevo
    // Solo esta pestaña: al volver a entrar al portal siempre arranca en claro
    try { sessionStorage.setItem(CLAVE, nuevo) } catch { /* sin almacenamiento: solo esta página */ }
  }, [])
  return { tema, alternar }
}

export function BotonTema() {
  const { tema, alternar } = useTema()
  return (
    <button type="button" className="btn-icono" onClick={alternar}
      aria-label={tema === 'oscuro' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'} title="Tema">
      {tema === 'oscuro' ? (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="5" /><path d="M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" /></svg>
      ) : (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></svg>
      )}
    </button>
  )
}
