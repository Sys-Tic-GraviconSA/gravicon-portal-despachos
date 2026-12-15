import type { NextConfig } from 'next'

// La CSP de las páginas (con nonce por petición) la pone proxy.ts. Aquí solo la de lo que no pasa por él
// (API JSON y archivos estáticos): no ejecutan nada ni se pueden enmarcar.
const cspSinPaginas = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"

const config: NextConfig = {
  // El círculo «N» de desarrollo tapaba el botón de configuración de la barra
  devIndicators: false,
  poweredByHeader: false,
  serverExternalPackages: ['googleapis'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/api/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store' },
          { key: 'Content-Security-Policy', value: cspSinPaginas },
        ],
      },
    ]
  },
}

export default config
