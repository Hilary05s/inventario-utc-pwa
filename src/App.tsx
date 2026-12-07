import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { ArrowRight, Building2, Clock, Sparkles } from 'lucide-react';
import { MainLayout } from './components/layout/MainLayout';
import { MENU_ITEMS, obtenerModulosFrecuentes } from './components/layout/menuConfig';
import {
  AsignacionesAdmin,
  AuthProvider,
  LoginPage,
  ProtectedRoute,
  useAuth,
  UsuariosPage,
} from './modules/auth-usuarios';
import { AuditoriaPage } from './modules/auditoria';
import { CatalogosPage, EstructuraFisicaPage } from './modules/catalogos-estructura';
import { ReportesPage } from './modules/documentos-reportes';
import { EscanerPage } from './modules/escaner';
import { InventarioPage } from './modules/inventario';
import { NotificacionesPage } from './modules/notificaciones';
import { PrestamosPage } from './modules/prestamos';
import { ModuloResguardosMovimientos } from './modules/resguardos-movimientos';

function DashboardInicio() {
  const { usuario, rolNombre, edificiosAsignados, hasPermission } = useAuth();

  const itemsPermitidos = MENU_ITEMS.filter((item) => hasPermission(item.permission));
  const { frecuentes, otros, tieneHistorial } = obtenerModulosFrecuentes(
    usuario?.id ?? null,
    itemsPermitidos,
    6,
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Tarjeta de bienvenida */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Bienvenido, {usuario?.nombre} {usuario?.apellidos}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Rol activo:{' '}
              <span className="font-semibold capitalize text-slate-800">{rolNombre}</span>
            </p>
          </div>
          {edificiosAsignados.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                <Building2 className="h-3.5 w-3.5" />
                Edificios:
              </span>
              {edificiosAsignados.map((ed) => (
                <span
                  key={ed.edificioId}
                  className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
                >
                  {ed.clave ? `${ed.clave} - ` : ''}
                  {ed.nombre}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Módulos frecuentes / accesos rápidos */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {tieneHistorial ? (
              <Clock className="h-4 w-4 text-slate-500" />
            ) : (
              <Sparkles className="h-4 w-4 text-slate-500" />
            )}
            <h2 className="text-sm font-semibold text-slate-800">
              {tieneHistorial ? 'Módulos que visitas con frecuencia' : 'Accesos rápidos'}
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            {tieneHistorial
              ? 'Ordenados según tu actividad reciente'
              : 'Se adaptará automáticamente a los módulos que más uses'}
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {frecuentes.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300 hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-700" />
                </div>
                <div className="mt-4">
                  <h3 className="text-base font-semibold text-slate-900">{item.label}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">{item.description}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Resto de módulos disponibles para su rol */}
      {otros.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-700">Otros módulos disponibles</h2>
          <div className="flex flex-wrap gap-2">
            {otros.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                >
                  <Icon className="h-3.5 w-3.5 text-slate-500" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function ResguardosRuta() {
  const { usuario } = useAuth();
  return <ModuloResguardosMovimientos usuarioRealId={usuario?.id ?? null} />;
}

function PrestamosRuta() {
  const { usuario } = useAuth();
  return <PrestamosPage usuarioRealId={usuario?.id ?? null} />;
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          {/* Rutas protegidas dentro del MainLayout */}
          <Route
            element={
              <ProtectedRoute>
                <MainLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardInicio />} />

            <Route
              path="usuarios"
              element={
                <ProtectedRoute requiredPermissions="usuarios">
                  <UsuariosPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="asignaciones"
              element={
                <ProtectedRoute requiredPermissions="asignaciones">
                  <AsignacionesAdmin />
                </ProtectedRoute>
              }
            />

            <Route
              path="estructura-fisica"
              element={
                <ProtectedRoute requiredPermissions={['adscripciones', 'edificios_espacios']}>
                  <EstructuraFisicaPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="catalogos"
              element={
                <ProtectedRoute
                  requiredPermissions={['series_familias_articulos', 'marcas_modelos_tipos']}
                >
                  <CatalogosPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="inventario"
              element={
                <ProtectedRoute requiredPermissions="inventario">
                  <InventarioPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="escaner"
              element={
                <ProtectedRoute requiredPermissions="escaner">
                  <EscanerPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="resguardos"
              element={
                <ProtectedRoute requiredPermissions="resguardos">
                  <ResguardosRuta />
                </ProtectedRoute>
              }
            />

            <Route
              path="prestamos"
              element={
                <ProtectedRoute requiredPermissions="prestamos">
                  <PrestamosRuta />
                </ProtectedRoute>
              }
            />

            <Route
              path="reportes"
              element={
                <ProtectedRoute requiredPermissions="reportes">
                  <ReportesPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="notificaciones"
              element={
                <ProtectedRoute requiredPermissions="notificaciones">
                  <NotificacionesPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="auditoria"
              element={
                <ProtectedRoute requiredPermissions="auditoria">
                  <AuditoriaPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
