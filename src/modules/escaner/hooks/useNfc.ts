import { useEffect, useRef, useState } from 'react';

// Tipos mínimos de Web NFC (todavía no vienen en lib.dom de TypeScript).
type LectorEvento = { serialNumber?: string; message?: { records?: Array<{ recordType?: string; data?: DataView }> } };
type OpcionesNfc = { signal?: AbortSignal };
type LectorNfc = { scan: (opciones?: OpcionesNfc) => Promise<void>; write: (message: { records: Array<{ recordType: string; data: string }> }, opciones?: OpcionesNfc) => Promise<void>; onreading: ((event: LectorEvento) => void) | null; onreadingerror: (() => void) | null };
type NavegadorNfc = Navigator & { NDEFReader?: new () => LectorNfc };

export interface LecturaNfc {
  /** UID (número de serie) de la etiqueta, si el navegador lo expone. */
  uid?: string;
  /** Primer registro NDEF legible como texto, o cadena vacía. */
  ndef: string;
}

interface OpcionesUseNfc {
  /** Se llama una vez por etiqueta leída; después el lector deja de escuchar. */
  onLectura: (lectura: LecturaNfc) => void;
  /** Mensajes de estado para mostrar al usuario (inicio, cancelación, errores, escritura). */
  onEstado: (mensaje: string) => void;
}

/** Decodifica el primer registro NDEF con contenido (en los de tipo "text" omite el prefijo de idioma). */
function leerTextoNdef(event: LectorEvento): string {
  return event.message?.records?.map((r) => {
    if (!r.data) return '';
    const bytes = new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength);
    const offset = r.recordType === 'text' && bytes.length ? 1 + (bytes[0] & 0x3f) : 0;
    return new TextDecoder().decode(bytes.subarray(offset));
  }).find(Boolean) || '';
}

/** Lectura y escritura de etiquetas NFC con Web NFC (Chrome para Android con HTTPS). */
export function useNfc({ onLectura, onEstado }: OpcionesUseNfc) {
  const [leyendo, setLeyendo] = useState(false);
  const [escribiendo, setEscribiendo] = useState(false);
  // Un solo controlador para leer o escribir: Web NFC no permite ambas operaciones a la vez de forma útil.
  const controladorNfc = useRef<AbortController | null>(null);

  // Al salir de la página se libera el lector NFC para que no siga escuchando etiquetas.
  useEffect(() => () => { controladorNfc.current?.abort(); controladorNfc.current = null; }, []);

  const soportado = typeof navigator !== 'undefined' && Boolean((navigator as NavegadorNfc).NDEFReader);

  /** Detiene cualquier lectura o escritura NFC en curso. */
  const detener = () => {
    controladorNfc.current?.abort(); controladorNfc.current = null;
    setLeyendo(false); setEscribiendo(false);
  };

  const cancelar = () => {
    const accion = escribiendo ? 'Escritura' : 'Lectura';
    detener(); onEstado(`${accion} NFC cancelada.`);
  };

  const leer = async () => {
    const Reader = (navigator as NavegadorNfc).NDEFReader;
    if (!Reader) { onEstado('Este navegador no ofrece Web NFC. Prueba en Chrome para Android con HTTPS.'); return; }
    detener();
    const controlador = new AbortController(); controladorNfc.current = controlador;
    // Tras una lectura (o un error) se deja de escuchar, para no seguir reaccionando a etiquetas cercanas.
    const terminarLectura = () => {
      if (controladorNfc.current === controlador) { controlador.abort(); controladorNfc.current = null; }
      setLeyendo(false);
    };
    try {
      const lector = new Reader();
      lector.onreading = (event) => {
        onLectura({ uid: event.serialNumber, ndef: leerTextoNdef(event) });
        terminarLectura();
      };
      lector.onreadingerror = () => { onEstado('No se pudo leer la etiqueta NFC.'); terminarLectura(); };
      setLeyendo(true); await lector.scan({ signal: controlador.signal });
      if (!controlador.signal.aborted) onEstado('Acerca una etiqueta NFC al dispositivo.');
    } catch (e) {
      if (controlador.signal.aborted) return; // Cancelada por el usuario o al salir de la página
      terminarLectura(); onEstado(e instanceof Error ? e.message : 'No se pudo iniciar NFC.');
    }
  };

  /** Escribe `texto` como registro NDEF de tipo texto en la próxima etiqueta que se acerque. */
  const escribir = async (texto: string) => {
    const Reader = (navigator as NavegadorNfc).NDEFReader;
    if (!Reader || !texto.trim()) return;
    detener();
    const controlador = new AbortController(); controladorNfc.current = controlador;
    setEscribiendo(true); onEstado('Acerca una etiqueta NFC para escribir el texto.');
    try { await new Reader().write({ records: [{ recordType: 'text', data: texto.trim() }] }, { signal: controlador.signal }); onEstado('Texto NDEF escrito correctamente.'); }
    catch (e) { if (!controlador.signal.aborted) onEstado(e instanceof Error ? e.message : 'No se pudo escribir NDEF.'); }
    finally { if (controladorNfc.current === controlador) { controladorNfc.current = null; setEscribiendo(false); } }
  };

  return { soportado, leyendo, escribiendo, leer, escribir, cancelar };
}
