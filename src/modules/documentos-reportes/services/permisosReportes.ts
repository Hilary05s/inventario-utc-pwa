// Qué reportes puede ver cada rol, según la tabla configuracion_reportes.
//
// Reglas (una fila por reporte; la columna `tipo` es la clave del reporte, por ejemplo
// "inventario_general" o "reporte_inventario_general"):
//   - activo = false                   -> nadie lo ve.
//   - roles_permitidos vacío o null    -> lo ven todos los roles con acceso a /reportes.
//   - roles_permitidos con roles       -> solo esos roles. Acepta ["administrador","secretaria"],
//                                         {"administrador": true, ...} o "administrador, secretaria".
//                                         "*" o "todos" equivale a todos los roles.
//   - formato_salida                   -> "pdf", "excel" (o "xlsx") o ambos ("ambos", "pdf,excel", vacío).
//   - nombre / descripcion             -> si vienen, reemplazan a los textos del catálogo.
//   - Reporte SIN fila en la tabla     -> se muestra (todavía no se ha configurado).
// Si la tabla no se puede leer, la pantalla no muestra reportes y avisa (no se adivina).
// Esto solo decide qué se OFRECE en pantalla; quién puede leer los datos lo decide la base.
import { supabase } from '../../../config/supabase';
import type { Json } from '../../../types/database.types';
import type { TipoReporte } from '../types';
import { CATALOGO_REPORTES } from './reportesService';

export interface FormatosPermitidos {
  pdf: boolean;
  excel: boolean;
}

export interface ReportePermitido {
  tipo: TipoReporte;
  nombre: string;
  descripcion: string;
  formatos: FormatosPermitidos;
}

export interface FilaConfiguracionReporte {
  id: number;
  tipo: string | null;
  nombre: string;
  descripcion: string | null;
  formato_salida: string | null;
  roles_permitidos: Json | null;
  activo: boolean | null;
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

/** "admin" y "administrador" son el mismo rol (igual que en auth-usuarios). */
function normalizarRol(rol: string): string {
  const r = normalizar(rol);
  return r === 'admin' ? 'administrador' : r;
}

const TIPOS = new Set<string>(CATALOGO_REPORTES.map((r) => r.tipo));

function tipoDeFila(tipo: string | null): TipoReporte | null {
  if (!tipo) return null;
  const t = normalizar(tipo).replace(/^reporte_/, '');
  return TIPOS.has(t) ? (t as TipoReporte) : null;
}

/** Lista de roles permitidos, o null si se permite a todos. */
export function leerRolesPermitidos(valor: Json | null): Set<string> | null {
  let roles: string[] = [];
  if (Array.isArray(valor)) {
    roles = valor.filter((v): v is string => typeof v === 'string');
  } else if (typeof valor === 'string') {
    roles = valor.split(/[,;]/);
  } else if (valor && typeof valor === 'object') {
    roles = Object.entries(valor)
      .filter(([, permitido]) => permitido === true || permitido === 'true' || (typeof permitido === 'string' && permitido !== '' && permitido !== 'none'))
      .map(([rol]) => rol);
  }
  const conjunto = new Set(roles.map(normalizarRol).filter(Boolean));
  if (conjunto.size === 0 || conjunto.has('*') || conjunto.has('todos')) return null;
  return conjunto;
}

export function leerFormatos(valor: string | null): FormatosPermitidos {
  const v = normalizar(valor ?? '');
  const pdf = v.includes('pdf');
  const excel = v.includes('excel') || v.includes('xlsx');
  return pdf || excel ? { pdf, excel } : { pdf: true, excel: true };
}

/**
 * Aplica la configuración al rol del usuario. Puro (sin red): se puede probar aparte.
 * Si hay varias filas del mismo reporte, manda la de menor id.
 */
export function aplicarConfiguracion(filas: FilaConfiguracionReporte[], rolNombre: string): ReportePermitido[] {
  const rol = normalizarRol(rolNombre);
  const porTipo = new Map<TipoReporte, FilaConfiguracionReporte>();
  for (const fila of [...filas].sort((a, b) => a.id - b.id)) {
    const tipo = tipoDeFila(fila.tipo);
    if (tipo && !porTipo.has(tipo)) porTipo.set(tipo, fila);
  }

  return CATALOGO_REPORTES.flatMap((base): ReportePermitido[] => {
    const fila = porTipo.get(base.tipo);
    if (!fila) return [{ ...base, formatos: { pdf: true, excel: true } }];
    if (fila.activo === false) return [];
    const roles = leerRolesPermitidos(fila.roles_permitidos);
    if (roles && !roles.has(rol)) return [];
    const formatos = leerFormatos(fila.formato_salida);
    return [{
      tipo: base.tipo,
      nombre: fila.nombre?.trim() || base.nombre,
      descripcion: fila.descripcion?.trim() || base.descripcion,
      formatos,
    }];
  });
}

function traducir(e: { message: string; code?: string }): string {
  if (e.code === '42501' || /permission denied|row-level security/i.test(e.message)) {
    return 'No se pudo leer la configuración de reportes (faltan permisos de lectura en configuracion_reportes).';
  }
  if (/failed to fetch|network/i.test(e.message)) {
    return 'No hay conexión con el servidor para consultar qué reportes tienes disponibles.';
  }
  return e.message;
}

/** Reportes que el rol puede ver, en el orden del catálogo. */
export async function cargarReportesPermitidos(rolNombre: string): Promise<ReportePermitido[]> {
  const { data, error } = await supabase
    .from('configuracion_reportes')
    .select('id,tipo,nombre,descripcion,formato_salida,roles_permitidos,activo')
    .order('id');
  if (error) throw new Error(traducir(error));
  return aplicarConfiguracion((data ?? []) as FilaConfiguracionReporte[], rolNombre);
}
