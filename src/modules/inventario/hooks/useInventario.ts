import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { OperacionPendiente } from '../../../config/offlineDb';
import {
  listarOperacionesPendientesBienes,
  sincronizarColaInventario,
} from '../services/inventarioOfflineService';
import { cargarDatosInventario } from '../services/inventarioService';
import type { DatosInventario } from '../types';

function suscribirConexion(avisar: () => void) {
  window.addEventListener('online', avisar);
  window.addEventListener('offline', avisar);
  return () => {
    window.removeEventListener('online', avisar);
    window.removeEventListener('offline', avisar);
  };
}

export function useEnLinea(): boolean {
  return useSyncExternalStore(
    suscribirConexion,
    () => (typeof navigator !== 'undefined' ? navigator.onLine : true),
    () => true,
  );
}

export function useInventario(usuarioId: number | null) {
  const enLinea = useEnLinea();
  const [datos, setDatos] = useState<DatosInventario | null>(null);
  const [pendientes, setPendientes] = useState<OperacionPendiente[]>([]);
  const [cargando, setCargando] = useState(true);
  const [sincronizando, setSincronizando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [avisoSync, setAvisoSync] = useState<string | null>(null);
  const sincronizandoRef = useRef(false);

  const obtenerSnapshot = useCallback(async () => {
    const [resDatos, cola] = await Promise.all([
      cargarDatosInventario(usuarioId),
      listarOperacionesPendientesBienes(),
    ]);
    return { resDatos, cola };
  }, [usuarioId]);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const { resDatos, cola } = await obtenerSnapshot();
      setDatos(resDatos);
      setPendientes(cola);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo cargar el inventario.';
      setError(msg);
      try {
        const cola = await listarOperacionesPendientesBienes();
        setPendientes(cola);
      } catch {
        // Ignorar fallo secundario en lectura de IndexedDB
      }
    } finally {
      setCargando(false);
    }
  }, [obtenerSnapshot]);

  const sincronizarAhora = useCallback(async () => {
    if (sincronizandoRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const colaActual = await listarOperacionesPendientesBienes();
    if (colaActual.length === 0) {
      setPendientes([]);
      return;
    }

    sincronizandoRef.current = true;
    setSincronizando(true);
    try {
      const res = await sincronizarColaInventario();
      if (res.sincronizados > 0 || res.fallidos > 0) {
        const partes: string[] = [];
        if (res.sincronizados > 0) {
          partes.push(
            `${res.sincronizados} ${res.sincronizados === 1 ? 'operación sincronizada' : 'operaciones sincronizadas'} con Supabase`,
          );
        }
        if (res.fallidos > 0) {
          partes.push(`${res.fallidos} con error (revisa la cola offline)`);
        }
        if (res.advertencias.length > 0) {
          partes.push(res.advertencias[0]);
        }
        setAvisoSync(partes.join(' · '));
      }
      const { resDatos, cola } = await obtenerSnapshot();
      setDatos(resDatos);
      setPendientes(cola);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo sincronizar la cola offline.';
      setError(msg);
    } finally {
      sincronizandoRef.current = false;
      setSincronizando(false);
    }
  }, [obtenerSnapshot]);

  useEffect(() => {
    let cancelado = false;

    const iniciar = async () => {
      try {
        const { resDatos, cola } = await obtenerSnapshot();
        if (cancelado) return;
        setDatos(resDatos);
        setPendientes(cola);
        setError(null);
      } catch (err) {
        if (cancelado) return;
        const msg = err instanceof Error ? err.message : 'No se pudo cargar el inventario.';
        setError(msg);
        try {
          const cola = await listarOperacionesPendientesBienes();
          if (!cancelado) setPendientes(cola);
        } catch {
          // Ignorar fallo secundario en lectura de IndexedDB
        }
      } finally {
        if (!cancelado) setCargando(false);
      }
    };

    void iniciar();
    return () => {
      cancelado = true;
    };
  }, [obtenerSnapshot]);

  useEffect(() => {
    const manejarOnline = () => {
      void sincronizarAhora();
    };
    window.addEventListener('online', manejarOnline);

    let cancelado = false;
    const verificarInicial = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const colaActual = await listarOperacionesPendientesBienes();
      if (!cancelado && colaActual.length > 0) {
        await sincronizarAhora();
      }
    };
    void verificarInicial();

    return () => {
      cancelado = true;
      window.removeEventListener('online', manejarOnline);
    };
  }, [sincronizarAhora]);

  return {
    datos,
    pendientes,
    cargando,
    sincronizando,
    enLinea,
    error,
    avisoSync,
    limpiarAvisoSync: () => setAvisoSync(null),
    recargar,
    sincronizarAhora,
  };
}
