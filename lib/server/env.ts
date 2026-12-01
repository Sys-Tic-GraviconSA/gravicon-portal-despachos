import dotenv from 'dotenv'

if (!process.env.NEXT_RUNTIME) dotenv.config({ path: '.env.local', quiet: true }) // Next.js ya carga .env.local; esto es para scripts

export function env(clave: string, porDefecto?: string): string {
  const v = process.env[clave]?.trim()
  if (v) return v
  if (porDefecto !== undefined) return porDefecto
  throw new Error(`Falta la variable de entorno ${clave}`)
}

export const enProduccion = !!process.env.VERCEL || process.env.NODE_ENV === 'production'
