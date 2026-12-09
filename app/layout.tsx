import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { headers } from 'next/headers'
import RegistrarSW from '@/components/RegistrarSW'
import './globals.css'

// Lato en todo el portal (mismos archivos que Gravicon-Vision, licencia OFL en app/fonts/OFL.txt)
const lato = localFont({
  src: [
    { path: './fonts/lato-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/lato-700.woff2', weight: '700', style: 'normal' },
    { path: './fonts/lato-900.woff2', weight: '900', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-lato',
})

export const metadata: Metadata = {
  title: 'Mis despachos · Gravicon',
  description: 'Portal de clientes de Gravicon: sus despachos de agregados en tiempo real',
  robots: { index: false, follow: false },
  icons: { icon: '/favicon.ico', apple: '/icon-192.png' },
  appleWebApp: { capable: true, title: 'Despachos', statusBarStyle: 'default' },
}

export const viewport: Viewport = { colorScheme: 'light dark', themeColor: '#ffffff' }

// Fija el tema antes de pintar para que no parpadee. Siempre entra en claro; el oscuro que elija con el botón
// dura solo esa pestaña (sessionStorage). Se borra la preferencia vieja guardada para siempre (localStorage).
const TEMA = `try{localStorage.removeItem('pcd-tema');document.documentElement.dataset.theme=sessionStorage.getItem('pcd-tema')==='dark'?'dark':'light'}catch(e){document.documentElement.dataset.theme='light'}`

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Nonce de esta petición (proxy.ts): sin él la CSP bloquea este script en línea
  const nonce = (await headers()).get('x-nonce') ?? undefined
  return (
    <html lang="es" className={lato.variable} suppressHydrationWarning>
      <head><script nonce={nonce} dangerouslySetInnerHTML={{ __html: TEMA }} /></head>
      <body>{children}<RegistrarSW /></body>
    </html>
  )
}
