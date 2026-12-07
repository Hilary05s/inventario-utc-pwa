import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Building2,
  CloudOff,
  Loader2,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  EVENTO_COLA_OFFLINE,
  listarPendientesModulosBase,
  sincronizarModulosBaseOffline,
  useOnlineStatus,
} from '../../modules/auth-usuarios/offlineHelper';
import { useAuth } from '../../modules/auth-usuarios/useAuth';
import { CampanaNotificaciones } from '../../modules/notificaciones';
import { MENU_ITEMS, registrarVisitaModulo } from './menuConfig';

const SIDEBAR_COLLAPSED_KEY = 'inventario_utc_sidebar_collapsed';

function leerSidebarInicial(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

interface MainLayoutProps {
  children?: ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  const { usuario, rolNombre, edificiosAsignados, hasPermission, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(leerSidebarInicial);
  const enLinea = useOnlineStatus();
  const [pendientesOffline, setPendientesOffline] = useState(0);
  const [sincronizando, setSincronizando] = useState(false);
  const [avisoSync, setAvisoSync] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // ignorar
      }
      return next;
    });
  };

  // Registrar visitas a módulos para mostrar accesos frecuentes en Inicio
  useEffect(() => {
    registrarVisitaModulo(usuario?.id ?? null, location.pathname);
  }, [usuario?.id, location.pathname]);

  const actualizarConteoPendientes = useCallback(async () => {
    const lista = await listarPendientesModulosBase();
    setPendientesOffline(lista.length);
  }, []);

  const ejecutarSincronizacion = useCallback(async () => {
    if (!navigator.onLine) return;
    setSincronizando(true);
    try {
      const res = await sincronizarModulosBaseOffline();
      await actualizarConteoPendientes();
      if (res.sincronizadas > 0) {
        setAvisoSync(
          `Se sincronizaron ${res.sincronizadas} cambio(s) pendiente(s) con el servidor.`,
        );
        setTimeout(() => setAvisoSync(null), 4000);
      }
    } finally {
      setSincronizando(false);
    }
  }, [actualizarConteoPendientes]);

  useEffect(() => {
    let activo = true;
    listarPendientesModulosBase()
      .then((lista) => {
        if (activo) setPendientesOffline(lista.length);
      })
      .catch(() => {});

    const onCambioCola = () => {
      void actualizarConteoPendientes();
    };
    const onOnline = () => {
      void ejecutarSincronizacion();
    };

    window.addEventListener(EVENTO_COLA_OFFLINE, onCambioCola);
    window.addEventListener('online', onOnline);
    return () => {
      activo = false;
      window.removeEventListener(EVENTO_COLA_OFFLINE, onCambioCola);
      window.removeEventListener('online', onOnline);
    };
  }, [actualizarConteoPendientes, ejecutarSincronizacion]);

  const visibleItems = MENU_ITEMS.filter((item) => hasPermission(item.permission));

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const renderNavLinks = (compacto: boolean, onItemClick?: () => void) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
      {visibleItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            title={compacto ? item.label : undefined}
            onClick={onItemClick}
            className={({ isActive }) =>
              `flex items-center rounded-lg py-2.5 text-sm font-medium transition ${
                compacto ? 'justify-center px-2' : 'gap-3 px-3'
              } ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!compacto && <span className="truncate">{item.label}</span>}
          </NavLink>
        );
      })}
    </nav>
  );

  const renderSidebarFooter = (compacto: boolean) => (
    <div className="border-t border-slate-200 p-2.5">
      {!compacto && edificiosAsignados.length > 0 && (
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
        title={compacto ? 'Cerrar sesión' : undefined}
        className={`flex w-full items-center rounded-lg py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 ${
          compacto ? 'justify-center px-2' : 'gap-2.5 px-3'
        }`}
      >
        <LogOut className="h-4 w-4 shrink-0" />
        {!compacto && <span>Cerrar sesión</span>}
      </button>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar Desktop (retraíble) */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-slate-200 bg-white transition-all duration-200 lg:flex ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-slate-200 ${
            sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-4'
          }`}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Package className="h-4 w-4" />
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">Inventario UTC</p>
              <p className="truncate text-xs text-slate-500">Control Patrimonial</p>
            </div>
          )}
        </div>
        {renderNavLinks(sidebarCollapsed)}
        {renderSidebarFooter(sidebarCollapsed)}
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
            {renderNavLinks(false, () => setSidebarOpen(false))}
            {renderSidebarFooter(false)}
          </aside>
        </div>
      )}

      {/* Contenido principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-6">
          <div className="flex items-center gap-2.5">
            {/* Botón drawer móvil */}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Abrir menú"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Botón retraer/expandir menú en escritorio */}
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              className="hidden rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 lg:inline-flex"
              title={sidebarCollapsed ? 'Expandir menú lateral' : 'Retraer menú lateral'}
              aria-label={sidebarCollapsed ? 'Expandir menú lateral' : 'Retraer menú lateral'}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-5 w-5" />
              ) : (
                <PanelLeftClose className="h-5 w-5" />
              )}
            </button>

            <span className="text-sm font-semibold text-slate-800 lg:hidden">Inventario UTC</span>
          </div>

          <div className="flex items-center gap-3">
            {hasPermission('notificaciones') && (
              <CampanaNotificaciones usuarioId={usuario?.id ?? null} />
            )}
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

        {/* Banner de estado offline / sincronización */}
        {!enLinea && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 lg:px-6">
            <div className="flex items-center gap-2">
              <CloudOff className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                <strong>Sin conexión a internet.</strong> Estás trabajando con datos locales
                {pendientesOffline > 0
                  ? ` (${pendientesOffline} cambio(s) en cola para sincronizar).`
                  : '.'}
              </span>
            </div>
          </div>
        )}

        {enLinea && pendientesOffline > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-900 lg:px-6">
            <span>
              Tienes <strong>{pendientesOffline}</strong> cambio(s) offline pendientes de
              sincronizar.
            </span>
            <button
              type="button"
              disabled={sincronizando}
              onClick={() => void ejecutarSincronizacion()}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {sincronizando ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>{sincronizando ? 'Sincronizando...' : 'Sincronizar ahora'}</span>
            </button>
          </div>
        )}

        {avisoSync && (
          <div className="border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800 lg:px-6">
            {avisoSync}
          </div>
        )}

        {/* Área de contenido */}
        <main className="flex-1 p-4 lg:p-6">{children ?? <Outlet />}</main>
      </div>
    </div>
  );
}
