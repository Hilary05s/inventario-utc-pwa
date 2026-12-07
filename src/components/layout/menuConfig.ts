import {
  ArrowLeftRight,
  Bell,
  Building2,
  ClipboardCheck,
  FileBarChart2,
  FolderTree,
  LayoutDashboard,
  Package,
  QrCode,
  ShieldCheck,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface MenuItem {
  label: string;
  description: string;
  to: string;
  icon: LucideIcon;
  permission: string | string[];
  accent: string;
  end?: boolean;
}

export const MENU_ITEMS: MenuItem[] = [
  {
    label: 'Inicio',
    description: 'Resumen general y accesos rápidos',
    to: '/',
    icon: LayoutDashboard,
    permission: 'dashboard',
    accent: 'bg-slate-100 text-slate-700',
    end: true,
  },
  {
    label: 'Inventario',
    description: 'Consulta, alta y edición de bienes',
    to: '/inventario',
    icon: Package,
    permission: 'inventario',
    accent: 'bg-blue-50 text-blue-700',
  },
  {
    label: 'Escáner QR / NFC',
    description: 'Lectura rápida y vinculación de etiquetas',
    to: '/escaner',
    icon: QrCode,
    permission: 'escaner',
    accent: 'bg-indigo-50 text-indigo-700',
  },
  {
    label: 'Préstamos',
    description: 'Solicitudes, devoluciones y formatos PDF',
    to: '/prestamos',
    icon: ArrowLeftRight,
    permission: 'prestamos',
    accent: 'bg-amber-50 text-amber-700',
  },
  {
    label: 'Resguardos y Movimientos',
    description: 'Control de resguardos y traslados internos',
    to: '/resguardos',
    icon: ClipboardCheck,
    permission: 'resguardos',
    accent: 'bg-emerald-50 text-emerald-700',
  },
  {
    label: 'Usuarios',
    description: 'Cuentas, roles y folios SIIA de profesores',
    to: '/usuarios',
    icon: Users,
    permission: 'usuarios',
    accent: 'bg-violet-50 text-violet-700',
  },
  {
    label: 'Asignaciones',
    description: 'Alcance por edificio y responsables de aula',
    to: '/asignaciones',
    icon: UserCheck,
    permission: 'asignaciones',
    accent: 'bg-cyan-50 text-cyan-700',
  },
  {
    label: 'Estructura Física',
    description: 'Adscripciones, carreras, edificios y espacios',
    to: '/estructura-fisica',
    icon: Building2,
    permission: ['adscripciones', 'edificios_espacios'],
    accent: 'bg-teal-50 text-teal-700',
  },
  {
    label: 'Catálogos de Bienes',
    description: 'Series, familias, artículos, marcas y modelos',
    to: '/catalogos',
    icon: FolderTree,
    permission: ['series_familias_articulos', 'marcas_modelos_tipos'],
    accent: 'bg-orange-50 text-orange-700',
  },
  {
    label: 'Documentos y Reportes',
    description: 'Exportación de reportes en PDF y Excel',
    to: '/reportes',
    icon: FileBarChart2,
    permission: 'reportes',
    accent: 'bg-rose-50 text-rose-700',
  },
  {
    label: 'Notificaciones',
    description: 'Avisos de préstamos y alertas del sistema',
    to: '/notificaciones',
    icon: Bell,
    permission: 'notificaciones',
    accent: 'bg-sky-50 text-sky-700',
  },
  {
    label: 'Auditoría',
    description: 'Historial de cambios y comparación de registros',
    to: '/auditoria',
    icon: ShieldCheck,
    permission: 'auditoria',
    accent: 'bg-slate-200 text-slate-800',
  },
];

interface RegistroVisita {
  count: number;
  lastVisit: number;
}

function getStorageKey(usuarioId: number): string {
  return `inventario_utc_visitas_${usuarioId}`;
}

export function leerVisitasModulos(usuarioId: number | null): Record<string, RegistroVisita> {
  if (!usuarioId) return {};
  try {
    const raw = localStorage.getItem(getStorageKey(usuarioId));
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, RegistroVisita>;
  } catch {
    return {};
  }
}

export function registrarVisitaModulo(usuarioId: number | null, pathname: string): void {
  if (!usuarioId || pathname === '/' || pathname === '/login') return;
  const item = MENU_ITEMS.find((m) => m.to !== '/' && pathname.startsWith(m.to));
  if (!item) return;

  try {
    const actuales = leerVisitasModulos(usuarioId);
    const previo = actuales[item.to];
    actuales[item.to] = {
      count: (previo?.count ?? 0) + 1,
      lastVisit: Date.now(),
    };
    localStorage.setItem(getStorageKey(usuarioId), JSON.stringify(actuales));
  } catch {
    // ignorar si localStorage no está disponible
  }
}

export function obtenerModulosFrecuentes(
  usuarioId: number | null,
  itemsPermitidos: MenuItem[],
  limite = 6,
): { frecuentes: (MenuItem & { visitas: number })[]; otros: MenuItem[]; tieneHistorial: boolean } {
  const sinInicio = itemsPermitidos.filter((m) => m.to !== '/');
  const visitasMap = leerVisitasModulos(usuarioId);

  const conVisitas = sinInicio.map((item) => ({
    ...item,
    visitas: visitasMap[item.to]?.count ?? 0,
    lastVisit: visitasMap[item.to]?.lastVisit ?? 0,
  }));

  const tieneHistorial = conVisitas.some((item) => item.visitas > 0);

  const ordenados = [...conVisitas].sort((a, b) => {
    if (b.visitas !== a.visitas) return b.visitas - a.visitas;
    if (b.lastVisit !== a.lastVisit) return b.lastVisit - a.lastVisit;
    return 0;
  });

  const frecuentes = ordenados.slice(0, limite).map(({ lastVisit: _l, ...rest }) => {
    void _l;
    return rest;
  });
  const frecuentesSet = new Set(frecuentes.map((f) => f.to));
  const otros = sinInicio.filter((item) => !frecuentesSet.has(item.to));

  return { frecuentes, otros, tieneHistorial };
}
