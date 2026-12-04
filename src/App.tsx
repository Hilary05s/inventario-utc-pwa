import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MainLayout } from './components/layout/MainLayout';
import {
  AsignacionesAdmin,
  AuthProvider,
  LoginPage,
  ProtectedRoute,
  useAuth,
  UsuariosPage,
} from './modules/auth-usuarios';
import { CatalogosPage, EstructuraFisicaPage } from './modules/catalogos-estructura';
import { ReportesPage } from './modules/documentos-reportes';
import { EscanerPage } from './modules/escaner';
import { InventarioPage } from './modules/inventario';
import { NotificacionesPage } from './modules/notificaciones';
import { PrestamosPage } from './modules/prestamos';
import { ModuloResguardosMovimientos } from './modules/resguardos-movimientos';

function DashboardInicio() {
  const { usuario, rolNombre, edificiosAsignados } = useAuth();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h1 className="text-2xl font-bold text-slate-900">
          Bienvenido, {usuario?.nombre} {usuario?.apellidos}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Rol activo: <span className="font-semibold text-slate-800">{rolNombre}</span>
        </p>
        {edificiosAsignados.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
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
  );
}

function ModuloEnConstruccion({ titulo }: { titulo: string }) {
  return (
    <div className="mx-auto max-w-3xl rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
      <h2 className="text-lg font-semibold text-slate-900">{titulo}</h2>
      <p className="mt-1 text-sm text-slate-500">
        Módulo en desarrollo. La ruta ya está protegida por rol y permisos.
      </p>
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
                  <ModuloEnConstruccion titulo="Auditoría" />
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
