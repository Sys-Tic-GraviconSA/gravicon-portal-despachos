import { redirect, unstable_rethrow } from 'next/navigation'
import { sesionSinAceptar } from '@/lib/server/auth'
import FormLogin from '@/components/FormLogin'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Entrar · Mis despachos · Gravicon' }

export default async function Login() {
  let u = null
  try {
    u = await sesionSinAceptar()
  } catch (e) {
    unstable_rethrow(e)
    // sin conexión con Supabase: se muestra el formulario igual
  }
  if (u) redirect(u.esAdmin && !u.nits.length ? '/configuracion' : '/graficas')
  return <FormLogin />
}
