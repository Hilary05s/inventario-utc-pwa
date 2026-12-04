import { offlineDb, type FotoBienLocal, type FotoPendiente } from '../../../config/offlineDb';
import { supabase } from '../../../config/supabase';

const DRIVE_FUNCTION_NAME = (
  import.meta.env.VITE_DRIVE_EDGE_FUNCTION as string | undefined
)?.trim();

export function estaDriveConfigurado(): boolean {
  return Boolean(DRIVE_FUNCTION_NAME);
}

export function nombreFuncionDrive(): string | null {
  return DRIVE_FUNCTION_NAME || null;
}

function leerBlobComoDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.readAsDataURL(blob);
  });
}

function cargarImagen(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo decodificar la imagen.'));
    img.src = url;
  });
}

/**
 * Optimiza la foto tomada/subida (máximo 1280px) para ahorrar espacio en IndexedDB
 * y acelerar la subida cuando se conecte la Edge Function de Google Drive.
 */
export async function procesarFotoArchivo(file: File): Promise<{
  blob: Blob;
  previewDataUrl: string;
  fileName: string;
  mimeType: string;
}> {
  const originalUrl = await leerBlobComoDataUrl(file);
  try {
    const img = await cargarImagen(originalUrl);
    const maxDim = 1280;
    const escala = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    const ancho = Math.max(1, Math.round(img.width * escala));
    const alto = Math.max(1, Math.round(img.height * escala));

    const canvas = document.createElement('canvas');
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        blob: file,
        previewDataUrl: originalUrl,
        fileName: file.name,
        mimeType: file.type || 'image/jpeg',
      };
    }

    ctx.drawImage(img, 0, 0, ancho, alto);
    const mime = 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((res) => resolve(res), mime, 0.82),
    );

    if (!blob) {
      return {
        blob: file,
        previewDataUrl: originalUrl,
        fileName: file.name,
        mimeType: file.type || 'image/jpeg',
      };
    }

    const previewDataUrl = await leerBlobComoDataUrl(blob);
    const nombreBase = file.name.replace(/\.[^.]+$/, '') || 'bien';
    return {
      blob,
      previewDataUrl,
      fileName: `${nombreBase}.jpg`,
      mimeType: mime,
    };
  } catch {
    return {
      blob: file,
      previewDataUrl: originalUrl,
      fileName: file.name,
      mimeType: file.type || 'image/jpeg',
    };
  }
}

export async function guardarFotoPendienteOffline(foto: {
  blob: Blob;
  fileName: string;
  mimeType: string;
  previewDataUrl: string;
}): Promise<number> {
  const id = await offlineDb.fotosPendientes.add({
    blob: foto.blob,
    fileName: foto.fileName,
    mimeType: foto.mimeType,
    previewDataUrl: foto.previewDataUrl,
    creadoEn: new Date().toISOString(),
  });
  return Number(id);
}

export async function obtenerFotoPendiente(id: number): Promise<FotoPendiente | undefined> {
  return offlineDb.fotosPendientes.get(id);
}

export async function eliminarFotoPendiente(id: number): Promise<void> {
  await offlineDb.fotosPendientes.delete(id);
}

export async function guardarFotoBienLocal(clave: string, foto: {
  blob: Blob;
  fileName: string;
  mimeType: string;
  previewDataUrl: string;
}): Promise<void> {
  await offlineDb.fotosBienesLocales.put({
    clave,
    ...foto,
    actualizadoEn: new Date().toISOString(),
  });
}

export async function obtenerFotosBienesLocales(): Promise<Map<string, FotoBienLocal>> {
  const fotos = await offlineDb.fotosBienesLocales.toArray();
  return new Map(fotos.map((foto) => [foto.clave, foto]));
}

export async function migrarFotoBienLocal(origen: string, destino: string): Promise<void> {
  const foto = await offlineDb.fotosBienesLocales.get(origen);
  if (!foto) return;
  await offlineDb.transaction('rw', offlineDb.fotosBienesLocales, async () => {
    await offlineDb.fotosBienesLocales.put({ ...foto, clave: destino, actualizadoEn: new Date().toISOString() });
    await offlineDb.fotosBienesLocales.delete(origen);
  });
}

export interface ResultadoSubidaDrive {
  ok: boolean;
  url?: string;
  pendiente?: boolean;
  motivo?: string;
}

/**
 * Envía una fotografía a la Edge Function autenticada de Google Drive.
 * La URL/nombre de la función se configura en `VITE_DRIVE_EDGE_FUNCTION`.
 */
export async function subirFotoADrive(
  blob: Blob,
  fileName: string,
): Promise<ResultadoSubidaDrive> {
  if (!DRIVE_FUNCTION_NAME) {
    return {
      ok: false,
      pendiente: true,
      motivo:
        'La Edge Function de Google Drive está pendiente de configurar. La foto se conserva localmente en el dispositivo.',
    };
  }

  try {
    const formData = new FormData();
    formData.append('file', blob, fileName);
    formData.append('fileName', fileName);

    const { data, error } = await supabase.functions.invoke(DRIVE_FUNCTION_NAME, {
      body: formData,
    });

    if (error) {
      const contexto = (error as { context?: unknown }).context;
      if (contexto instanceof Response) {
        try {
          const cuerpo = await contexto.clone().json() as { error?: unknown };
          if (typeof cuerpo.error === 'string' && cuerpo.error.trim()) {
            return { ok: false, motivo: cuerpo.error };
          }
        } catch {
          // Mantener el mensaje estándar del SDK si el servidor no devuelve JSON.
        }
      }
      return {
        ok: false,
        motivo: `Error en la Edge Function de Drive (${DRIVE_FUNCTION_NAME}): ${error.message}`,
      };
    }

    const payload = (data ?? {}) as Record<string, unknown>;
    const enlace =
      (typeof payload.imagen_ruta === 'string' && payload.imagen_ruta) ||
      (typeof payload.url === 'string' && payload.url) ||
      (typeof payload.webViewLink === 'string' && payload.webViewLink) ||
      (typeof payload.fileUrl === 'string' && payload.fileUrl) ||
      '';

    if (!enlace) {
      return {
        ok: false,
        motivo: 'La Edge Function respondió sin un enlace de imagen reconocible.',
      };
    }

    return { ok: true, url: enlace };
  } catch (err) {
    return {
      ok: false,
      motivo:
        err instanceof Error
          ? err.message
          : 'No se pudo conectar con la Edge Function de Google Drive.',
    };
  }
}

