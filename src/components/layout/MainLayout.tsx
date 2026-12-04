import { useState, type ReactNode } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bell,
  Building2,
  ClipboardCheck,
  FileBarChart2,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  QrCode,
  ShieldCheck,
  UserCheck,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../../modules/auth-usuarios/useAuth';
import { CampanaNotificaciones } from '../../modules/notificaciones';

interface MenuItem {
  label: string;
  to: string;
  icon: LucideIcon;
  permission: string | string[];
  end?: boolean;
}

const MENU_ITEMS: MenuItem[] = [
  {
    label: 'Inicio',
    to: '/',
    icon: LayoutDashboard,
    permission: 'dashboard',
    end: true,
  },
  {
    label: 'Usuarios',
    to: '/usuarios',
    icon: Users,
    permission: 'usuarios',
  },
  {
    label: 'Asignaciones',
    to: '/asignaciones',
    icon: UserCheck,
    permission: 'asignaciones',
  },
  {
    label: 'Estructura Física',
    to: '/estructura-fisica',
    icon: Building2,
    permission: ['adscripciones', 'edificios_espacios'],
  },
  {
    label: 'Catálogos de Bienes',
    to: '/catalogos',
    icon: FolderTree,
    permission: ['series_familias_articulos', 'marcas_modelos_tipos'],
  },
  {
    label: 'Inventario',
    to: '/inventario',
    icon: Package,
    permission: 'inventario',
  },
  {
    label: 'Escáner QR / NFC',
    to: '/escaner',
    icon: QrCode,
    permission: 'escaner',
  },
  {
    label: 'Resguardos y Movimientos',
    to: '/resguardos',
    icon: ClipboardCheck,
    permission: 'resguardos',
  },
  {
    label: 'Préstamos',
    to: '/prestamos',
    icon: ArrowLeftRight,
    permission: 'prestamos',
  },
  {
    label: 'Documentos y Reportes',
    to: '/reportes',
    icon: FileBarChart2,
    permission: 'reportes',
  },
  {
    label: 'Notificaciones',
    to: '/notificaciones',
    icon: Bell,
    permission: 'notificaciones',
  },
  {
    label: 'Auditoría',
    to: '/auditoria',
    icon: ShieldCheck,
    permission: 'auditoria',
  },
];

interface MainLayoutProps {
  children?: ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  const { usuario, rolNombre, edificiosAsignados, hasPermission, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const visibleItems = MENU_ITEMS.filter((item) => hasPermission(item.permission));

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const renderNavLinks = (onItemClick?: () => void) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {visibleItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onItemClick}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  const renderSidebarFooter = () => (
    <div className="border-t border-slate-200 p-3">
      {edificiosAsignados.length > 0 && (
        <div className="mb-3 rounded-lg bg-slate-50 px-3 py-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Building2 className="h-3.5 w-3.5" />
            <span>Edificios asignados ({edificiosAsignados.length})</span>
          </div>
          <p className="mt-1 truncate text-xs text-slate-700">
            {edificiosAsignados.map((e) => e.clave || e.nombre).join(', ')}
          </p>
        </div>
      )}
      <button
        type="button"
        onClick={handleLogout}
        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50"
      >
        <LogOut className="h-4 w-4" />
        <span>Cerrar sesión</span>
      </button>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar Desktop */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Package className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">Inventario UTC</p>
            <p className="truncate text-xs text-slate-500">Control Patrimonial</p>
          </div>
        </div>
        {renderNavLinks()}
        {renderSidebarFooter()}
      </aside>

      {/* Sidebar Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
                  <Package className="h-4 w-4" />
                </div>
                <span className="text-sm font-bold text-slate-900">Inventario UTC</span>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                aria-label="Cerrar menú"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(() => setSidebarOpen(false))}
            {renderSidebarFooter()}
          </aside>
        </div>
      )}

      {/* Contenido principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Abrir menú"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-slate-800 lg:hidden">Inventario UTC</span>
          </div>

          <div className="flex items-center gap-3">
            {hasPermission('notificaciones') && <CampanaNotificaciones usuarioId={usuario?.id ?? null} />}
            <div className="text-right">
              <p className="text-sm font-medium text-slate-900">
                {usuario ? `${usuario.nombre} ${usuario.apellidos}` : 'Usuario'}
              </p>
              <div className="flex items-center justify-end gap-1.5">
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                  {rolNombre}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="hidden rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 hover:text-red-600 sm:inline-flex"
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Área de contenido */}
        <main className="flex-1 p-4 lg:p-6">{children ?? <Outlet />}</main>
      </div>
    </div>
  );
}
