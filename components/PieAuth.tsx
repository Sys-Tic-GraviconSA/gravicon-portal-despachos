import Link from 'next/link'

/** Pie de las pantallas de ingreso: conexión segura, términos y la empresa. */
export default function PieAuth() {
  return (
    <footer className="auth-pie">
      <div className="auth-pie-fila">
        <span className="auth-seguro">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><polyline points="9 12 11 14 15 10" /></svg>
          Conexión cifrada
        </span>
        <Link href="/politicas" className="auth-pie-enlace">Términos y privacidad</Link>
      </div>
      <p className="auth-pie-empresa">© 2026 Gravas, Agregados y Concretos S.A.</p>
    </footer>
  )
}
