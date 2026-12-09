import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { headers } from 'next/headers'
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
  icons: { icon: '/favicon.ico' },
}

export const viewport: Viewport = { colorScheme: 'light dark' }

// Fija el tema antes de pintar (guardado por el usuario o el del sistema) para que no parpadee
const TEMA = `try{var t=localStorage.getItem('pcd-tema');if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t}catch(e){}`

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Nonce de esta petición (proxy.ts): sin él la CSP bloquea este script en línea
  const nonce = (await headers()).get('x-nonce') ?? undefined
  return (
    <html lang="es" className={lato.variable} suppressHydrationWarning>
      <head><script nonce={nonce} dangerouslySetInnerHTML={{ __html: TEMA }} /></head>
      <body>{children}</body>
    </html>
  )
}
