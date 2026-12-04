// Valida que un código (QR, barras o NFC) no esté ya asignado a otro bien antes de vincularlo.
// Primero revisa la copia local del inventario (incluye cambios pendientes de sincronizar) y,
// si hay conexión, confirma contra Supabase por si la copia local está desactualizada.
import { supabase } from '../../../config/supabase';
import type { BienVista } from '../../inventario/types';
import { normalizarTexto } from '../../inventario/utils';

/** Columnas de `bienes` que identifican un bien al escanearlo. */
const COLUMNAS_IDENTIFICADORAS = [
  { columna: 'qr_codigo', clave: 'qrCodigo', etiqueta: 'QR' },
  { columna: 'codigo_barras', clave: 'codigoBarras', etiqueta: 'código de barras' },
  { columna: 'nfc_uid', clave: 'nfcUid', etiqueta: 'NFC' },
  { columna: 'num_inventario', clave: 'numInventario', etiqueta: 'número de inventario' },
  { columna: 'num_inventario_interno', clave: 'numInventarioInterno', etiqueta: 'número interno' },
] as const;

export interface BienConCodigo {
  numero: string;
  descripcion: string;
  /** Campo del otro bien donde está el código, por ejemplo "QR" o "número de inventario". */
  campoEtiqueta: string;
}

export interface ResultadoValidacionCodigo {
  /** Bien que ya usa el código, o null si está libre. */
  enUso: BienConCodigo | null;
  /** false si no se pudo consultar Supabase y solo se revisó la copia local. */
  verificadoEnServidor: boolean;
}

function esMismoBien(a: BienVista, b: BienVista): boolean {
  if (a.localTempId || b.localTempId) return a.localTempId === b.localTempId;
  return a.id === b.id;
}

function buscarEnCopiaLocal(codigo: string, bien: BienVista, bienes: BienVista[]): BienConCodigo | null {
  const buscado = normalizarTexto(codigo);
  for (const otro of bienes) {
    if (esMismoBien(otro, bien)) continue;
    for (const { clave, etiqueta } of COLUMNAS_IDENTIFICADORAS) {
      const valor = otro[clave];
      if (valor && normalizarTexto(valor) === buscado) {
        return {
          numero: otro.numInventario || otro.numInventarioInterno,
          descripcion: otro.descripcion,
          campoEtiqueta: etiqueta,
        };
      }
    }
  }
  return null;
}

async function buscarEnServidor(codigo: string, bien: BienVista): Promise<BienConCodigo | null> {
  const consultas = COLUMNAS_IDENTIFICADORAS.map(async ({ columna, etiqueta }) => {
    const { data, error } = await supabase
      .from('bienes')
      .select('id, num_inventario, num_inventario_interno, descripcion')
      .eq(columna, codigo)
      .limit(2);
    if (error) throw error;
    // Un bien pendiente de sincronizar todavía no existe en el servidor, así que no se excluye nada.
    const otro = (data ?? []).find((fila) => bien.localTempId || fila.id !== bien.id);
    return otro
      ? {
          numero: otro.num_inventario || otro.num_inventario_interno,
          descripcion: otro.descripcion,
          campoEtiqueta: etiqueta,
        }
      : null;
  });
  const resultados = await Promise.all(consultas);
  return resultados.find((r) => r !== null) ?? null;
}

/**
 * Revisa si `codigo` ya pertenece a un bien distinto de `bien`.
 * Compara contra QR, código de barras, NFC, número de inventario y número interno,
 * porque el escáner busca en todos ellos y un código repetido haría ambigua la lectura.
 */
export async function validarCodigoDisponible(p: {
  codigo: string;
  bien: BienVista;
  bienes: BienVista[];
}): Promise<ResultadoValidacionCodigo> {
  const codigo = p.codigo.trim();
  const local = buscarEnCopiaLocal(codigo, p.bien, p.bienes);
  if (local) return { enUso: local, verificadoEnServidor: false };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { enUso: null, verificadoEnServidor: false };
  }
  try {
    return { enUso: await buscarEnServidor(codigo, p.bien), verificadoEnServidor: true };
  } catch {
    // Sin red o sin permiso de consulta: se continúa con la validación local ya hecha.
    return { enUso: null, verificadoEnServidor: false };
  }
}
