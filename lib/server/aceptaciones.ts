import 'server-only'
import { rest } from './supabaseAuth'
import { origenPeticion } from './accesos'
import { VERSION_POLITICAS } from '../politicas'

// Aceptación de los términos y autorización de tratamiento de datos (tabla portal_aceptaciones, 004_aceptaciones.sql).
// Sin aceptar la versión vigente, la cuenta no ve nada del portal.

// Una vez aceptada, no cambia: se recuerda en memoria para no consultar Supabase en cada petición
const aceptadas = new Set<string>()

export async function aceptoVigente(usuario: string): Promise<boolean> {
  const clave = `${usuario}:${VERSION_POLITICAS}`
  if (aceptadas.has(clave)) return true
  const filas = await rest<{ id: number }[]>(
    `portal_aceptaciones?select=id&usuario=eq.${encodeURIComponent(usuario)}&version=eq.${encodeURIComponent(VERSION_POLITICAS)}&limit=1`)
  if (filas.length) aceptadas.add(clave)
  return filas.length > 0
}

/** Guarda la prueba de la aceptación: quién, qué versión, cuándo, desde qué IP y navegador. */
export async function guardarAceptacion(usuario: string): Promise<void> {
  const o = await origenPeticion()
  await rest('portal_aceptaciones?on_conflict=usuario,version', {
    metodo: 'POST', prefer: 'resolution=ignore-duplicates,return=minimal',
    cuerpo: { usuario, version: VERSION_POLITICAS, ip: o.ip, navegador: o.navegador },
  })
  aceptadas.add(`${usuario}:${VERSION_POLITICAS}`)
}

/** Última aceptación de cada cuenta (para el panel del administrador). */
export async function aceptacionesPorCuenta(): Promise<Map<string, { version: string; en: string }>> {
  const filas = await rest<{ usuario: string; version: string; en: string }[]>('portal_aceptaciones?select=usuario,version,en&order=en.desc&limit=10000')
  const m = new Map<string, { version: string; en: string }>()
  for (const f of filas) if (!m.has(f.usuario)) m.set(f.usuario, { version: f.version, en: f.en })
  return m
}
