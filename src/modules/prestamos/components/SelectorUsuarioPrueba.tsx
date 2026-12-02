import type { FilaUsuario } from '../types';

interface Props {
  /** Usuarios activos entre los que se puede elegir */
  usuarios: FilaUsuario[];
  /** Id del usuario con el que se está probando ahora */
  valor: number | null;
  onCambiar: (id: number) => void;
}

/**
 * TEMPORAL: mientras no exista el login (módulo auth-usuarios), se elige a mano
 * con qué usuario se prueba. Solo aparece en desarrollo (npm run dev).
 * Cuando exista el login, este componente se elimina y se usa el usuario real.
 */
export function SelectorUsuarioPrueba({ usuarios, valor, onCambiar }: Props) {
  if (!import.meta.env.DEV || usuarios.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
      <span className="font-medium">Modo de prueba:</span>
      <label htmlFor="usuario-prueba-prestamos">ver como</label>
      <select
        id="usuario-prueba-prestamos"
        value={valor ?? ''}
        onChange={(e) => onCambiar(Number(e.target.value))}
        className="rounded-md border border-amber-300 bg-white px-2 py-1 text-sm"
      >
        {usuarios.map((u) => (
          <option key={u.id} value={u.id}>
            {u.nombre} {u.apellidos} ({u.roles?.nombre ?? 'sin rol'})
          </option>
        ))}
      </select>
      <span className="text-amber-800">
        (se reemplazará por el usuario real cuando exista el login)
      </span>
    </div>
  );
}
