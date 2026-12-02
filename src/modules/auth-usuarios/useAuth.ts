import { createContext, useContext } from 'react';
import type { EdificioAsignado, RolPermisos, UsuarioSesion } from './types';

export interface AuthContextValue {
  usuario: UsuarioSesion | null;
  rolNombre: string;
  permisos: RolPermisos;
  edificiosAsignados: EdificioAsignado[];
  edificiosIds: number[];
  loading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasPermission: (permiso: string | string[]) => boolean;
  hasRole: (roles: string | string[]) => boolean;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de un <AuthProvider>.');
  }
  return ctx;
}
