import FormClave from '@/components/FormClave'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Contraseña · Mis despachos · Gravicon' }

export default async function Recuperar({ searchParams }: { searchParams: Promise<{ correo?: string | string[] }> }) {
  const { correo } = await searchParams
  const inicial = (Array.isArray(correo) ? correo[0] : correo ?? '').trim().toLowerCase().slice(0, 254)
  return <FormClave correoInicial={inicial} />
}
