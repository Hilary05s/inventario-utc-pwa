import { useEffect, useState } from 'react';
import { contarNoLeidas } from '../services/notificacionesService';
import { EVENTO_NOTIFICACIONES_CAMBIO } from '../utils';

/** Cada cuánto se vuelve a preguntar al servidor (60 s). */
export const INTERVALO_CONTADOR_MS = 60_000;

/**
 * Número de notificaciones sin leer del usuario, actualizado:
 *  - cada INTERVALO_CONTADOR_MS mientras la pestaña está visible y hay conexión,
 *  - al volver a la pestaña o recuperar la conexión,
 *  - al instante cuando la página de notificaciones marca alguna como leída.
 * Si una consulta falla se conserva el último número conocido (no se muestra error).
 */
export function useContadorNoLeidas(usuarioId: number | null): number {
  // Se guarda junto con el usuario al que pertenece, para no mostrar el número de otro.
  const [contador, setContador] = useState<{ usuarioId: number; total: number } | null>(null);

  useEffect(() => {
    if (usuarioId === null) return;
    let vigente = true;
    let ultimaConsulta = 0; // evita que una respuesta lenta pise a una más reciente

    const consultar = async () => {
      if (document.visibilityState === 'hidden' || !navigator.onLine) return;
      const id = ++ultimaConsulta;
      try {
        const total = await contarNoLeidas(usuarioId);
        if (vigente && id === ultimaConsulta) setContador({ usuarioId, total });
      } catch {
        // Sin red o sin permiso: se deja el último valor.
      }
    };

    void consultar();
    const intervalo = window.setInterval(() => void consultar(), INTERVALO_CONTADOR_MS);
    const alCambiar = () => void consultar();
    const alCambiarVisibilidad = () => { if (document.visibilityState === 'visible') void consultar(); };
    window.addEventListener(EVENTO_NOTIFICACIONES_CAMBIO, alCambiar);
    window.addEventListener('online', alCambiar);
    document.addEventListener('visibilitychange', alCambiarVisibilidad);
    return () => {
      vigente = false;
      window.clearInterval(intervalo);
      window.removeEventListener(EVENTO_NOTIFICACIONES_CAMBIO, alCambiar);
      window.removeEventListener('online', alCambiar);
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
    };
  }, [usuarioId]);

  return contador !== null && contador.usuarioId === usuarioId ? contador.total : 0;
}
