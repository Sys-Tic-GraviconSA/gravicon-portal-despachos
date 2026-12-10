import { redirect, unstable_rethrow } from 'next/navigation'
import { sesionSinAceptar } from '@/lib/server/auth'
import { aceptoVigente } from '@/lib/server/aceptaciones'
import TextoPoliticas from '@/components/TextoPoliticas'
import FormAceptar from '@/components/FormAceptar'
import { BotonTema } from '@/components/Tema'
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
    <main className="auth-fondo acep-fondo">
      {/* Una ventana para leer cómodo: el texto ocupa casi toda la altura y la casilla y los botones quedan siempre a la vista */}
      <section className="acep-ventana" role="dialog" aria-modal="true" aria-labelledby="acep-titulo">
        <header className="acep-cab">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-azul-informe.png" alt="Gravicon" className="acep-logo" width={120} height={55} />
          <div className="acep-cab-txt">
            <h1 id="acep-titulo">Términos de uso y privacidad</h1>
            <p>Hola, <strong>{u.nombre}</strong>. Léalos antes de empezar a usar el portal.</p>
          </div>
          <BotonTema />
        </header>
        <div className="acep-texto" tabIndex={0} aria-label="Términos de uso y aviso de privacidad">
          <TextoPoliticas />
        </div>
        <footer className="acep-pie">
          <FormAceptar version={VERSION_POLITICAS} />
        </footer>
      </section>
    </main>
  )
}
