import type { MetadataRoute } from 'next'

/** Mis despachos · Gravicon instalable como aplicación (Android, iPhone y escritorio) */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Mis despachos · Gravicon',
    short_name: 'Despachos',
    description: 'Portal de clientes de Gravicon: sus despachos de agregados en tiempo real',
    lang: 'es-CO',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
