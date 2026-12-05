import { useEstado } from './api/hooks'
import { Aviso } from './componentes/Aviso'
import { useHash, type Ruta } from './lib/useHash'
import { num } from './lib/formato'
import Asesor from './vistas/Asesor'
import Campana from './vistas/Campana'
import Riesgos from './vistas/Riesgos'

const TABS: { ruta: Ruta; texto: string }[] = [
  { ruta: 'asesor', texto: 'Asesor' },
  { ruta: 'campana', texto: 'Campaña' },
  { ruta: 'riesgos', texto: 'Riesgos y TI' },
]

export default function App() {
  const { ruta } = useHash()
  const estado = useEstado()
  const e = estado.data
  return (
    <div className="flex min-h-screen flex-col bg-plugin-fondo text-plugin-texto">
      <header className="flex items-center gap-4 bg-plugin-primario px-5 py-2 text-white">
        <img src="/logo.svg" alt="" className="h-7 w-7" />
        <span className="text-lg font-semibold">CreditPulse</span>
        <nav className="ml-6 flex gap-1">
          {TABS.map((t) => (
            <a
              key={t.ruta}
              href={`#${t.ruta}`}
              aria-current={ruta === t.ruta ? 'page' : undefined}
              className={`rounded px-3 py-1 text-sm ${ruta === t.ruta ? 'bg-plugin-acento text-plugin-primario font-semibold' : 'hover:bg-white/10'}`}
            >
              {t.texto}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-xs">
          {e?.motor === 'mock' && <span className="rounded bg-medio px-2 py-0.5 font-semibold text-plugin-primario">MOCK</span>}
          {e && <span>{e.dataset} · {num(e.filas)} filas · corte {e.fecha_corte}</span>}
        </div>
      </header>
      {estado.error && <Aviso mensaje={estado.error.message} onReintentar={() => estado.refetch()} />}
      <main className="flex-1">
        {ruta === 'asesor' && <Asesor />}
        {ruta === 'campana' && <Campana />}
        {ruta === 'riesgos' && <Riesgos />}
      </main>
    </div>
  )
}
