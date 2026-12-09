import { NextResponse, type NextRequest } from 'next/server'

/**
 * CSP con nonce por petición: solo corren los scripts que Next.js marca con el nonce de esta respuesta.
 * Reemplaza 'unsafe-inline' en script-src, así un script inyectado (XSS) no se ejecuta.
 * Los estilos siguen con 'unsafe-inline': React y ECharts usan el atributo style, que el nonce no cubre.
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const dev = process.env.NODE_ENV === 'development'
  const csp = [
    "default-src 'self'",
    // 'strict-dynamic': los scripts con nonce pueden cargar sus propios trozos (chunks); nada más
    // React en desarrollo usa eval() para reconstruir callstacks; en producción nunca
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    // Service worker y manifest de la app instalable (con 'strict-dynamic', script-src ya no admite 'self')
    "worker-src 'self'",
    "manifest-src 'self'",
    // Formulario de Programación General de Zoho Creator embebido en /programar
    "frame-src https://creatorapp.zohopublic.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "form-action 'self'",
    "base-uri 'self'",
  ].join('; ')

  const cabeceras = new Headers(request.headers)
  cabeceras.set('x-nonce', nonce)
  cabeceras.set('Content-Security-Policy', csp) // Next.js lee el nonce de aquí y lo pone en sus scripts
  const respuesta = NextResponse.next({ request: { headers: cabeceras } })
  respuesta.headers.set('Content-Security-Policy', csp)
  return respuesta
}

export const config = {
  matcher: [
    {
      // Páginas solamente: la API responde JSON y los archivos estáticos no ejecutan scripts
      source: '/((?!api|_next/static|_next/image|favicon.ico|video|fonts|.*\\.(?:png|jpg|ico|woff2|mp4)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
}
