import { redirect, unstable_rethrow } from 'next/navigation'
import { sesionSinAceptar } from '@/lib/server/auth'
import { aceptoVigente } from '@/lib/server/aceptaciones'
import TextoPoliticas from '@/components/TextoPoliticas'
import FormAceptar from '@/components/FormAceptar'
import { VERSION_POLITICAS } from '@/lib/politicas'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Términos y privacidad · Mis despachos · Gravicon' }

// Antes de usar el portal por primera vez (o cuando cambian los textos): aceptar términos y autorizar el tratamiento de datos.
export default async function Aceptar() {
  let u = null
  let acepto = false
  try {
    u = await sesionSinAceptar()
    acepto = !!u && (await aceptoVigente(u.id))
  } catch (e) {
    unstable_rethrow(e)
    console.error('aceptar: no se pudo verificar:', (e as Error).message)
  }
  if (!u) redirect('/login')
  if (acepto) redirect('/graficas')
  return (
    <main className="politicas">
      <div className="politicas-caja">
        <h1>Antes de empezar<span className="auth-punto">.</span></h1>
        <p className="auth-sub">Hola, {u.nombre}. Lea los términos de uso del portal y el aviso de privacidad.</p>
        <div className="politicas-scroll" tabIndex={0} aria-label="Términos de uso y aviso de privacidad">
          <TextoPoliticas />
        </div>
        <FormAceptar version={VERSION_POLITICAS} />
      </div>
    </main>
  )
}
