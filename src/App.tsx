// ARCHIVO TEMPORAL SOLO PARA PROBAR EN TU COMPUTADORA.
// No lo subas: antes del commit restaura el original con:
//   git restore src/App.tsx
import { useState } from 'react'
import { PrestamosPage } from './modules/prestamos'
import { ModuloResguardosMovimientos } from './modules/resguardos-movimientos'

type Modulo = 'resguardos' | 'prestamos'

const MODULOS: { valor: Modulo; etiqueta: string }[] = [
  { valor: 'resguardos', etiqueta: 'Resguardos y movimientos' },
  { valor: 'prestamos', etiqueta: 'Préstamos' },
]

function App() {
  const [modulo, setModulo] = useState<Modulo>('resguardos')

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-slate-900 px-4 py-2 text-white">
        <div className="mx-auto flex max-w-7xl items-center gap-2 sm:px-2">
          <span className="mr-2 text-sm font-semibold">Inventario UTC</span>
          {MODULOS.map((m) => (
            <button
              key={m.valor}
              type="button"
              onClick={() => setModulo(m.valor)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                modulo === m.valor ? 'bg-white text-slate-900' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {m.etiqueta}
            </button>
          ))}
        </div>
      </header>

      {modulo === 'resguardos' ? <ModuloResguardosMovimientos /> : <PrestamosPage />}
    </div>
  )
}

export default App