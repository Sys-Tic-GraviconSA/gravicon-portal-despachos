import { redirect, unstable_rethrow } from 'next/navigation'
import { sesionSinAceptar } from '@/lib/server/auth'
import { aceptoVigente } from '@/lib/server/aceptaciones'
import TextoPoliticas from '@/components/TextoPoliticas'
import FormAceptar from '@/components/FormAceptar'
import { BotonTema } from '@/components/Tema'
import { VERSION_POLITICAS } from '@/lib/politicas'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Términos y privacidad · Mis despachos · Gravicon' }

const PUNTOS = [
  { t: 'Solo ve lo de su empresa', d: 'Sus despachos y su programación, por el NIT de su cuenta.' },
  { t: 'Su cuenta, protegida', d: 'Registramos entradas e intentos fallidos para detectar accesos ajenos.' },
  { t: 'Sus datos, a su alcance', d: 'Puede consultarlos, corregirlos o pedir que se borren.' },
]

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
    <main className="auth-fondo">
      <div className="auth-tarjeta">
        <aside className="auth-arte" aria-hidden="true">
          <div className="auth-luces" />
          <div className="auth-frase">
            <p>Su información,</p>
            <p>en buenas manos.</p>
            <span>Antes de empezar, lea cómo cuidamos su cuenta y sus datos.</span>
          </div>
          <ul className="acep-puntos">
            {PUNTOS.map((p, i) => (
              <li key={p.t}>
                <span className="acep-num">{i + 1}</span>
                <div><strong>{p.t}</strong><span>{p.d}</span></div>
              </li>
            ))}
          </ul>
        </aside>

        <section className="auth-panel acep-panel">
          <header className="auth-top">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-azul-informe.png" alt="Gravicon" className="logo-auth acep-logo" width={120} height={55} />
            <BotonTema />
          </header>

          <div className="acep-cuerpo">
            <div>
              <h1 className="acep-titulo">Antes de empezar<span className="auth-punto">.</span></h1>
              <p className="auth-sub">Hola, <strong>{u.nombre}</strong>. Lea los términos de uso y el aviso de privacidad del portal.</p>
            </div>
            <div className="acep-texto" tabIndex={0} aria-label="Términos de uso y aviso de privacidad">
              <TextoPoliticas />
            </div>
            <FormAceptar version={VERSION_POLITICAS} />
          </div>
        </section>
      </div>
    </main>
  )
}
