import { useEffect, useState } from 'react';
import { armarPrestamos, cargarDatosPrestamos } from '../services/prestamosService';
import type { DatosPrestamos, PrestamoVista } from '../types';

interface Estado {
  datos: DatosPrestamos | null;
  prestamos: PrestamoVista[];
  cargando: boolean;
  error: string | null;
}

export function usePrestamos() {
  const [estado, setEstado] = useState<Estado>({
    datos: null,
    prestamos: [],
    cargando: true,
    error: null,
  });
  // Cada vez que sube este número, se vuelve a cargar desde Supabase.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelado = false;

    cargarDatosPrestamos()
      .then((datos) => {
        if (cancelado) return;
        // Fecha de hoy (local) para decidir qué préstamos activos ya vencieron
        const hoy = new Date().toLocaleDateString('en-CA');
        setEstado({
          datos,
          prestamos: armarPrestamos(datos, hoy),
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
