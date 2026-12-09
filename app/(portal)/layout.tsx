import { redirect, unstable_rethrow } from 'next/navigation'
import { sesionSinAceptar } from '@/lib/server/auth'
import { aceptoVigente } from '@/lib/server/aceptaciones'
import PortalShell from '@/components/PortalShell'
import type { Usuario } from '@/lib/server/usuarios'

export const dynamic = 'force-dynamic'

// Marco del portal (barra lateral, filtros, pestañas). Exige sesión en cada página.
export default async function LayoutPortal({ children }: { children: React.ReactNode }) {
  let u: Usuario | null
  let acepto = false
  try {
    u = await sesionSinAceptar()
    acepto = !!u && (await aceptoVigente(u.id))
  } catch (e) {
    unstable_rethrow(e) // señales internas de Next.js (redirect, render dinámico)
    console.error('portal: no se pudo verificar la sesión:', (e as Error).message)
    return (
      <main className="page-state" style={{ minHeight: '100dvh', justifyContent: 'center' }}>
        <strong>No pudimos conectarnos en este momento</strong>
        <p>Es una falla temporal de conexión. Espere unos segundos y recargue la página.</p>
        <a className="action-btn" href="/graficas">Reintentar</a>
      </main>
    )
  }
  if (!u) redirect('/login')
  // Sin aceptar los términos y la autorización de datos vigentes no se ve nada del portal
  if (!acepto) redirect('/aceptar')
  return <PortalShell nombre={u.nombre} correo={u.correo} esAdmin={u.esAdmin}>{children}</PortalShell>
}
