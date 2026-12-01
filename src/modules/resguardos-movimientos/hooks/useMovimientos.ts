import { useEffect, useState } from 'react';
import { armarMovimientos, cargarDatosMovimientos } from '../services/movimientosService';
import type { DatosMovimientos, MovimientoVista } from '../types';

interface Estado {
  datos: DatosMovimientos | null;
  movimientos: MovimientoVista[];
  cargando: boolean;
  error: string | null;
}

export function useMovimientos() {
  const [estado, setEstado] = useState<Estado>({
    datos: null,
    movimientos: [],
    cargando: true,
    error: null,
  });
  // Cada vez que sube este número, se vuelve a cargar desde Supabase.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelado = false;

    cargarDatosMovimientos()
      .then((datos) => {
        if (cancelado) return;
        setEstado({
          datos,
          movimientos: armarMovimientos(datos),
          cargando: false,
          error: null,
        });
      })
      .catch((e: unknown) => {
        if (cancelado) return;
        setEstado((anterior) => ({
          ...anterior,
          cargando: false,
          error: e instanceof Error ? e.message : 'Error desconocido',
        }));
      });

    return () => {
      cancelado = true;
    };
  }, [version]);

  const recargar = () => {
    setEstado((anterior) => ({ ...anterior, cargando: true, error: null }));
    setVersion((v) => v + 1);
  };

  return { ...estado, recargar };
}