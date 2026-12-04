import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  Clock,
  Info,
  Printer,
  Undo2,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Notificacion } from './types';

/**
 * Evento de ventana que se emite cuando cambia el estado de lectura de las notificaciones,
 * para que la campana del menú actualice su contador sin esperar al siguiente intervalo.
 */
export const EVENTO_NOTIFICACIONES_CAMBIO = 'notificaciones:cambio';

export function avisarCambioNotificaciones(): void {
  window.dispatchEvent(new Event(EVENTO_NOTIFICACIONES_CAMBIO));
}

export interface InfoTipoNotificacion {
  etiqueta: string;
  icono: LucideIcon;
  /** Clases de Tailwind para el círculo del icono. */
  color: string;
}

/**
 * Tipos que hoy crean los otros módulos (columna `tipo`, texto libre).
 * Si un módulo agrega un tipo nuevo, se muestra con el estilo genérico hasta registrarlo aquí.
 */
export const TIPOS_NOTIFICACION: Record<string, InfoTipoNotificacion> = {
  bien_perdido: { etiqueta: 'Bien perdido', icono: AlertTriangle, color: 'bg-red-100 text-red-700' },
  nuevo_prestamo: { etiqueta: 'Nuevo préstamo', icono: ArrowLeftRight, color: 'bg-blue-100 text-blue-700' },
  prestamo_entre_profesores: { etiqueta: 'Préstamo entre profesores', icono: Users, color: 'bg-indigo-100 text-indigo-700' },
  aviso_director: { etiqueta: 'Aviso al director', icono: Info, color: 'bg-slate-200 text-slate-700' },
  formato_secretaria: { etiqueta: 'Formato para imprimir', icono: Printer, color: 'bg-emerald-100 text-emerald-700' },
  prestamo_devuelto: { etiqueta: 'Préstamo devuelto', icono: Undo2, color: 'bg-teal-100 text-teal-700' },
  prestamo_vencido: { etiqueta: 'Préstamo vencido', icono: Clock, color: 'bg-amber-100 text-amber-800' },
};

const TIPO_GENERICO: InfoTipoNotificacion = { etiqueta: 'Aviso', icono: Bell, color: 'bg-slate-100 text-slate-600' };

export function infoTipo(tipo: string): InfoTipoNotificacion {
  return TIPOS_NOTIFICACION[tipo] ?? { ...TIPO_GENERICO, etiqueta: tipo.replace(/_/g, ' ') || TIPO_GENERICO.etiqueta };
}

export interface DestinoNotificacion {
  ruta: string;
  texto: string;
  /** Permiso de ruta necesario para mostrar el enlace (el mismo que usa App.tsx). */
  permiso: string;
}

/** A qué pantalla lleva una notificación, si aplica. */
export function destinoNotificacion(n: Notificacion): DestinoNotificacion | null {
  if (n.prestamoId !== null) {
    return {
      ruta: '/prestamos',
      texto: n.prestamoFolio ? `Ver préstamo ${n.prestamoFolio}` : 'Ir a préstamos',
      permiso: 'prestamos',
    };
  }
  if (n.tipo === 'bien_perdido') return { ruta: '/inventario', texto: 'Ir a inventario', permiso: 'inventario' };
  return null;
}

/** "hace 5 min", "hace 3 h", "ayer" o la fecha corta. */
export function formatearFechaRelativa(iso: string | null, ahora = Date.now()): string {
  if (!iso) return '';
  const fecha = new Date(iso);
  const ms = fecha.getTime();
  if (Number.isNaN(ms)) return '';
  const minutos = Math.floor((ahora - ms) / 60000);
  if (minutos < 1) return 'hace un momento';
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `hace ${horas} h`;
  if (horas < 48) return 'ayer';
  return fecha.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatearFechaCompleta(iso: string | null): string {
  if (!iso) return '';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '';
  return fecha.toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' });
}
