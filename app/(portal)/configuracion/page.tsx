import { redirect } from 'next/navigation'
import { adminSesion } from '@/lib/server/auth'
import AdminUsuarios from '@/components/AdminUsuarios'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Usuarios · Configuración · Gravicon' }

// Configuración → Usuarios. Solo el administrador (PORTAL_ADMIN_EMAIL); cualquier otra cuenta vuelve a sus despachos.
export default async function Configuracion() {
  if (!(await adminSesion())) redirect('/graficas')
  return <AdminUsuarios />
}
