'use client'

import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([BarChart, LineChart, PieChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer])

export type Opciones = echarts.EChartsCoreOption

/** Gráfica de ECharts que se redimensiona con su caja. `alClic` recibe el nombre de la categoría. */
export default function Grafica({ opciones, alto = 300, alClic, etiqueta }: {
  opciones: Opciones; alto?: number; alClic?: (nombre: string) => void; etiqueta: string
}) {
  const caja = useRef<HTMLDivElement>(null)
  const chart = useRef<echarts.ECharts | null>(null)
  const clic = useRef(alClic)
  clic.current = alClic

  useEffect(() => {
    if (!caja.current) return
    const c = echarts.init(caja.current, undefined, { renderer: 'canvas' })
    chart.current = c
    c.on('click', p => clic.current?.(String(p.name)))
    const ro = new ResizeObserver(() => c.resize())
    ro.observe(caja.current)
    return () => { ro.disconnect(); c.dispose(); chart.current = null }
  }, [])

  // El canvas no hereda la letra de la página: se le pasa la misma (Lato) a textos, ejes y tooltips
  useEffect(() => {
    if (!chart.current || !caja.current) return
    const fontFamily = getComputedStyle(caja.current).fontFamily
    chart.current.setOption({ textStyle: { fontFamily }, ...opciones }, true)
    if (document.fonts?.status === 'loading') document.fonts.ready.then(() => chart.current?.setOption({ textStyle: { fontFamily } }))
  }, [opciones])

  return <div ref={caja} role="img" aria-label={etiqueta} style={{ width: '100%', height: alto }} />
}
