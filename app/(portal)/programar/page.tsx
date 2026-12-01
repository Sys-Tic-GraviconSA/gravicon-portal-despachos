export const metadata = { title: 'Programar · Mis despachos · Gravicon' }

/** Formulario de Programación General (Zoho Creator, app despachos-agregados), publicado para embeber */
const FORMULARIO = 'https://creatorapp.zohopublic.com/gravicon/despachos-agregados/form-embed/Formulario_de_Programaci_n_General/3kEqB0j0WzhUGEm4kg9zzxhktGmnfza3TBbJwfmBepZMWU6fg0aUSaq0NaqXs74KYFO8edMueAF8dDBzeAfBBS2nsJnD3NvZ9XeM'

export default function Programar() {
  return (
    <section className="programar">
      <h3 className="seccion-titulo">Programar despachos</h3>
      <iframe src={FORMULARIO} title="Formulario de Programación General" className="programar-form" scrolling="no" />
    </section>
  )
}
