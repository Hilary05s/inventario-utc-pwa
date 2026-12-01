import type { ReactNode } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from './useAuth';

interface ProtectedRouteProps {
  requiredPermissions?: string | string[];
  allowedRoles?: string | string[];
  children?: ReactNode;
}

export function ProtectedRoute({
  requiredPermissions,
  allowedRoles,
  children,
}: ProtectedRouteProps) {
  const { isAuthenticated, loading, rolNombre, hasPermission, hasRole } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <Loader2 className="h-8 w-8 animate-spin text-slate-800" />
          <p className="text-sm font-medium">Verificando sesión...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const permisoValido = requiredPermissions ? hasPermission(requiredPermissions) : true;
  const rolValido = allowedRoles ? hasRole(allowedRoles) : true;

  if (!permisoValido || !rolValido) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center p-4">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">Acceso denegado</h2>
          <p className="mt-2 text-sm text-slate-600">
            Tu rol actual (<span className="font-medium text-slate-800">{rolNombre}</span>) no tiene
            permisos para acceder a esta sección.
          </p>
          <div className="mt-6">
            <Link
              to="/"
              className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              Volver al inicio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return children ? <>{children}</> : <Outlet />;
}
