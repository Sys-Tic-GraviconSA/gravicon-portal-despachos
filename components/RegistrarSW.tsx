'use client'

import { useEffect } from 'react'

/** Registra el service worker (public/sw.js) que permite instalar la app en el celular */
export default function RegistrarSW() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    // En desarrollo no hace falta y estorba (recargas, herramientas de Next): se quita si quedó registrado
    if (process.env.NODE_ENV !== 'production') {
      navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {})
      return
    }
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {})
  }, [])
  return null
}
