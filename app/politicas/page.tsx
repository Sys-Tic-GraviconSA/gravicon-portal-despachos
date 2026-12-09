import Link from 'next/link'
import TextoPoliticas from '@/components/TextoPoliticas'
import { BotonTema } from '@/components/Tema'

export const metadata = { title: 'Términos y privacidad · Mis despachos · Gravicon' }

// Pública: se puede leer antes de entrar (enlace en el inicio de sesión).
export default function Politicas() {
  return (
    <main className="auth-fondo">
      <article className="acep-hoja">
        <header className="acep-hoja-top">
          <Link href="/login" className="action-btn">← Volver</Link>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-azul-informe.png" alt="Gravicon" className="acep-logo-hoja" width={120} height={55} />
          <BotonTema />
        </header>
        <h1 className="acep-titulo">Términos y privacidad<span className="auth-punto">.</span></h1>
        <p className="auth-sub">Portal de Clientes de Despachos de Gravicon.</p>
        <TextoPoliticas />
      </article>
    </main>
  )
}
