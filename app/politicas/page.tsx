import Link from 'next/link'
import TextoPoliticas from '@/components/TextoPoliticas'

export const metadata = { title: 'Términos y privacidad · Mis despachos · Gravicon' }

// Pública: se puede leer antes de entrar (enlace en el inicio de sesión).
export default function Politicas() {
  return (
    <main className="politicas">
      <div className="politicas-caja">
        <p><Link href="/login">← Volver</Link></p>
        <h1>Términos y privacidad<span className="auth-punto">.</span></h1>
        <p className="auth-sub">Portal de Clientes de Despachos de Gravicon.</p>
        <TextoPoliticas />
      </div>
    </main>
  )
}
