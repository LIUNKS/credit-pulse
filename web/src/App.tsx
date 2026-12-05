import { useEstado } from './api/hooks'
import Fondo from './componentes/Fondo'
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
    <div className="relative isolate flex min-h-screen overflow-x-hidden flex-col bg-plugin-fondo text-plugin-texto">
      <Fondo />
      <header className="flex min-h-[52px] flex-nowrap items-stretch gap-x-3 sm:flex-wrap sm:gap-x-4 gap-y-0 bg-plugin-primario px-3 text-white sm:gap-7 sm:px-5">
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <img src="/assets/logo-creditpulse-icon.svg" alt="" className="h-7 w-7" />
          <span className="font-display text-base sm:text-[19px] font-bold tracking-[-0.01em]">
            Credit<span className="text-plugin-acento-claro">Pulse</span>
          </span>
          <span className="hidden rounded-sm bg-plugin-lima px-1.5 py-0.5 font-mono text-[11px] font-medium text-plugin-primario sm:inline">Versión final</span>
        </div>
        <nav aria-label="Vistas" className="flex min-w-0 items-stretch gap-0 overflow-x-auto sm:gap-1">
          {TABS.map((t) => (
            <a
              key={t.ruta}
              href={`#${t.ruta}`}
              aria-current={ruta === t.ruta ? 'page' : undefined}
              className={`flex items-center whitespace-nowrap border-y-[3px] border-t-transparent px-2 text-sm sm:px-3.5 no-underline ${ruta === t.ruta ? 'border-b-plugin-lima font-semibold text-white' : 'border-b-transparent font-medium text-plugin-nav hover:text-white'}`}
            >
              {t.texto}
            </a>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-3 sm:flex">
          {e?.motor === 'mock' && <span className="rounded-sm bg-medio px-2 py-0.5 text-xs font-bold text-medio-texto">MOCK</span>}
          {e && (
            <div className="flex items-center gap-2 rounded-md border border-plugin-ink-linea px-2.5 py-1.5 font-mono text-xs text-plugin-sobre-ink">
              <span className="h-2 w-2 rounded-full bg-plugin-lima" />
              <span className="hidden sm:inline">{e.dataset} · </span>{num(e.filas)} filas<span className="hidden sm:inline"> · corte {e.fecha_corte}</span>
            </div>
          )}
        </div>
      </header>
      {estado.error && <Aviso mensaje={estado.error.message} onReintentar={() => estado.refetch()} />}
      <main key={ruta} className="entrar flex-1">
        {ruta === 'asesor' && <Asesor />}
        {ruta === 'campana' && <Campana />}
        {ruta === 'riesgos' && <Riesgos />}
      </main>
    </div>
  )
}
