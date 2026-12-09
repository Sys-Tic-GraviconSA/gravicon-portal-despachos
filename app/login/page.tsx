import { redirect, unstable_rethrow } from 'next/navigation'
import { sesionSinAceptar } from '@/lib/server/auth'
import { aceptoVigente } from '@/lib/server/aceptaciones'
import FormLogin from '@/components/FormLogin'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Entrar · Mis despachos · Gravicon' }

export default async function Login() {
  let u = null
  let acepto = false
  try {
    u = await sesionSinAceptar()
    acepto = !!u && (await aceptoVigente(u.id))
  } catch (e) {
    unstable_rethrow(e)
    // sin conexión con Supabase: se muestra el formulario igual
  }
  if (u && !acepto) redirect('/aceptar')
  if (u) redirect(u.esAdmin && !u.nits.length ? '/configuracion' : '/graficas')
  return <FormLogin />
}
