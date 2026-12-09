'use client'

import { useEffect } from 'react'

/** Registra el service worker (public/sw.js) que permite instalar la app en el celular */
export default function RegistrarSW() {
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {})
  }, [])
  return null
}
