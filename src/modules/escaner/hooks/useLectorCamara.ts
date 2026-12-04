import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';

/** Formatos que reconoce la cámara: QR, DataMatrix y los códigos de barras comunes en etiquetas. */
const FORMATOS_SOPORTADOS = [
  Html5QrcodeSupportedFormats.QR_CODE, Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39, Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8, Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E, Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.CODABAR, Html5QrcodeSupportedFormats.DATA_MATRIX,
];

export type TipoCodigoLeido = 'qr' | 'barras';

interface OpcionesLectorCamara {
  /** id del elemento donde html5-qrcode dibuja el video (debe existir en el DOM). */
  idContenedor: string;
  /** Se llama justo antes de encender la cámara. */
  onIniciar?: () => void;
  /** Se llama con el texto ya recortado; la cámara se apaga después de una lectura. */
  onLeido: (texto: string, tipo: TipoCodigoLeido) => void;
  onError: (mensaje: string) => void;
}

/** Controla la cámara trasera para leer un código QR o de barras a la vez. */
export function useLectorCamara({ idContenedor, onIniciar, onLeido, onError }: OpcionesLectorCamara) {
  const [activa, setActiva] = useState(false);
  const scanner = useRef<Html5Qrcode | null>(null);

  // Al salir de la página se apaga la cámara.
  useEffect(() => () => { if (scanner.current?.isScanning) void scanner.current.stop().catch(() => undefined); }, []);

  const iniciar = async () => {
    onIniciar?.();
    setActiva(true);
    const lector = new Html5Qrcode(idContenedor, { verbose: false, formatsToSupport: FORMATOS_SOPORTADOS });
    scanner.current = lector;
    try {
      await lector.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 250, height: 180 } }, (texto, resultado) => {
        const formato = resultado.result.format?.formatName.toLowerCase() ?? '';
        onLeido(texto.trim(), formato.includes('qr') ? 'qr' : 'barras');
        void lector.stop().catch(() => undefined); setActiva(false);
      }, () => undefined);
    } catch (e) { onError(e instanceof Error ? e.message : 'No se pudo iniciar la cámara.'); setActiva(false); }
  };

  const detener = () => { void scanner.current?.stop().catch(() => undefined); setActiva(false); };

  const alternar = () => {
    if (activa) detener();
    else void iniciar();
  };

  return { activa, iniciar, detener, alternar };
}
