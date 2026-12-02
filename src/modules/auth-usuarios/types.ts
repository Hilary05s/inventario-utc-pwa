import type { Tables } from '../../types/database.types';

export type RolRow = Tables<'roles'>;
export type UsuarioRow = Tables<'usuarios'>;
export type EdificioRow = Tables<'edificios'>;
export type EspacioRow = Tables<'espacios'>;
export type AdscripcionRow = Tables<'adscripciones'>;
export type FolioSiiaRow = Tables<'folios_siia'>;
export type ProfesorIdentificadorRow = Tables<'profesor_identificadores'>;
export type UsuarioEdificioRow = Tables<'usuarios_edificios'>;
export type ResponsableEspacioRow = Tables<'responsables_espacio'>;

export type ContextoProfesor = 'edificio' | 'carrera';

export type NivelPermiso =
  | 'crud'
  | 'read'
  | 'read_only'
  | 'view_own'
  | 'view_notify'
  | 'create_view'
  | 'generate'
  | 'none';

export type ClavePermisoBD =
  | 'adscripciones'
  | 'series_familias_articulos'
  | 'marcas_modelos_tipos'
  | 'edificios_espacios'
  | 'usuarios_admin_dir_sec'
  | 'usuarios_profesor'
  | 'bienes'
  | 'resguardos'
  | 'prestamos_entre_profesores'
  | 'prestamos_externos'
  | 'notificaciones'
  | 'reportes'
  | 'auditoria'
  | 'folios_siia_identificadores';

export type RolPermisos = Record<string, unknown>;

export interface EdificioAsignado {
  asignacionId: number;
  edificioId: number;
  nombre: string;
  clave: string | null;
  direccion: string | null;
}

export interface UsuarioConRol extends UsuarioRow {
  rol: RolRow | null;
}

export interface UsuarioSesion {
  id: number;
  nombre: string;
  apellidos: string;
  email: string;
  puesto: string | null;
  telefono: string | null;
  activo: boolean;
  rolId: number | null;
  rolNombre: string;
  permisos: RolPermisos;
  edificiosAsignados: EdificioAsignado[];
  edificiosIds: number[];
}

export const ROLES_CONOCIDOS = {
  ADMINISTRADOR: 'administrador',
  DIRECTOR: 'director',
  SECRETARIA: 'secretaria',
  PROFESOR: 'profesor',
} as const;

export function normalizarRol(nombreRol?: string | null): string {
  if (!nombreRol) return '';
  return nombreRol
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function esAdministrador(nombreRol?: string | null): boolean {
  const norm = normalizarRol(nombreRol);
  return norm === 'administrador' || norm === 'admin';
}

export function esDirector(nombreRol?: string | null): boolean {
  return normalizarRol(nombreRol) === 'director';
}

export function esSecretaria(nombreRol?: string | null): boolean {
  return normalizarRol(nombreRol) === 'secretaria';
}

export function esProfesor(nombreRol?: string | null): boolean {
  return normalizarRol(nombreRol) === 'profesor';
}

/**
 * Mapeo de rutas/módulos de alto nivel a las claves exactas del JSONB `roles.permisos`.
 * Si cualquiera de las claves asociadas tiene un nivel distinto de "none", se concede acceso.
 */
const ALIAS_PERMISOS_BD: Record<string, ClavePermisoBD[]> = {
  usuarios: ['usuarios_admin_dir_sec', 'usuarios_profesor'],
  asignaciones: ['usuarios_admin_dir_sec', 'edificios_espacios', 'usuarios_profesor'],
  catalogos: [
    'adscripciones',
    'series_familias_articulos',
    'marcas_modelos_tipos',
    'edificios_espacios',
  ],
  inventario: ['bienes'],
  escaner: ['bienes'],
  resguardos: ['resguardos'],
  prestamos: ['prestamos_entre_profesores', 'prestamos_externos'],
  reportes: ['reportes'],
  notificaciones: ['notificaciones'],
  auditoria: ['auditoria'],
  folios_siia: ['folios_siia_identificadores'],
};

function valorPermisoConcedeAcceso(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const limpio = val.trim().toLowerCase();
    return limpio !== '' && limpio !== 'none' && limpio !== 'false' && limpio !== 'denied';
  }
  if (Array.isArray(val)) return val.length > 0;
  if (val && typeof val === 'object') {
    return Object.values(val as Record<string, unknown>).some(valorPermisoConcedeAcceso);
  }
  return Boolean(val);
}

/**
 * Evalúa si un usuario tiene permiso leyendo directamente el objeto JSONB `roles.permisos`
 * de la base de datos (claves exactas como `bienes`, `usuarios_profesor`, `auditoria`, etc.,
 * o alias de módulo como `usuarios`, `catalogos`, `inventario`, `prestamos`).
 */
export function evaluarPermiso(
  permisos: RolPermisos | null | undefined,
  rolNombre: string | null | undefined,
  permisoRequerido: string,
): boolean {
  const key = permisoRequerido.trim().toLowerCase();
  if (!key || key === 'dashboard') return true;

  if (permisos && typeof permisos === 'object' && !Array.isArray(permisos)) {
    if (permisos['*'] === true || permisos['all'] === true || permisos['todo'] === true) {
      return true;
    }

    // 1. Buscar coincidencia directa con una clave exacta de roles.permisos
    const directEntry = Object.entries(permisos).find(([k]) => k.toLowerCase() === key);
    if (directEntry) {
      return valorPermisoConcedeAcceso(directEntry[1]);
    }

    // 2. Buscar usando los alias de módulo hacia las claves reales de la BD
    const clavesMapeadas = ALIAS_PERMISOS_BD[key];
    if (clavesMapeadas) {
      const existeAlgunaClaveEnJsonb = clavesMapeadas.some((clave) => clave in permisos);
      if (existeAlgunaClaveEnJsonb) {
        return clavesMapeadas.some((clave) => valorPermisoConcedeAcceso(permisos[clave]));
      }
    }
  }

  // Respaldo mínimo solo si roles.permisos llegó completamente vacío
  if (esAdministrador(rolNombre)) return true;
  return false;
}

export function extraerPermisosObjeto(raw: unknown): RolPermisos {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as RolPermisos;
  }
  if (Array.isArray(raw)) {
    return { permisos: raw };
  }
  return {};
}
