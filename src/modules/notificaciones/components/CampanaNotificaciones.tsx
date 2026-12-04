import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useContadorNoLeidas } from '../hooks/useContadorNoLeidas';

interface Props {
  usuarioId: number | null;
}

/** Campana de la barra superior con el número de notificaciones sin leer. */
export function CampanaNotificaciones({ usuarioId }: Props) {
  const noLeidas = useContadorNoLeidas(usuarioId);
  const texto = noLeidas > 99 ? '99+' : String(noLeidas);
  const etiqueta = noLeidas === 0
    ? 'Notificaciones: ninguna sin leer'
    : `Notificaciones: ${noLeidas} sin leer`;

  return (
    <Link
      to="/notificaciones"
      className="relative inline-flex rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
      title={etiqueta}
      aria-label={etiqueta}
    >
      <Bell className="h-4 w-4" />
      {noLeidas > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-1.5 -top-1.5 min-w-[1.25rem] rounded-full bg-red-600 px-1 text-center text-[11px] font-semibold leading-5 text-white ring-2 ring-white"
        >
          {texto}
        </span>
      )}
    </Link>
  );
}
