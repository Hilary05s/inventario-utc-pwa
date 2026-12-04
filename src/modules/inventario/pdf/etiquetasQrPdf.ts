// Generación del PDF de etiquetas QR para bienes del inventario.
// jsPDF y qrcode se cargan solo al generar el PDF, para no hacer pesada la app.
// Todo ocurre en el navegador, así que funciona también sin conexión.
import type { jsPDF } from 'jspdf';
import type { BienVista } from '../types';

/** Formatos de etiqueta disponibles. Las medidas están en milímetros. */
export type FormatoEtiqueta = 'chica' | 'mediana' | 'individual';

interface DefinicionFormato {
  etiqueta: string;
  descripcion: string;
  /** Tamaño de la página: 'letter' o [ancho, alto] para impresoras de etiquetas */
  pagina: 'letter' | [number, number];
  columnas: number;
  filas: number;
  ancho: number;
  alto: number;
  margenIzquierdo: number;
  margenSuperior: number;
  separacionHorizontal: number;
  separacionVertical: number;
  /** Relleno interno de cada etiqueta */
  relleno: number;
  tamanoNumero: number;
  tamanoDescripcion: number;
  tamanoUbicacion: number;
  lineasDescripcion: number;
}

export const FORMATOS_ETIQUETA: Record<FormatoEtiqueta, DefinicionFormato> = {
  // Hoja carta con 30 etiquetas de 66.7 × 25.4 mm (medida tipo Avery 5160).
  chica: {
    etiqueta: 'Chica · 30 por hoja carta',
    descripcion: '66.7 × 25.4 mm, para bienes pequeños o accesorios.',
    pagina: 'letter',
    columnas: 3,
    filas: 10,
    ancho: 66.7,
    alto: 25.4,
    margenIzquierdo: 4.8,
    margenSuperior: 12.7,
    separacionHorizontal: 3.2,
    separacionVertical: 0,
    relleno: 2,
    tamanoNumero: 8,
    tamanoDescripcion: 6,
    tamanoUbicacion: 5.5,
    lineasDescripcion: 3,
  },
  // Hoja carta con 10 etiquetas de 101.6 × 50.8 mm (medida tipo Avery 5163).
  mediana: {
    etiqueta: 'Mediana · 10 por hoja carta',
    descripcion: '101.6 × 50.8 mm, para mobiliario y equipo de cómputo.',
    pagina: 'letter',
    columnas: 2,
    filas: 5,
    ancho: 101.6,
    alto: 50.8,
    margenIzquierdo: 4,
    margenSuperior: 12.7,
    separacionHorizontal: 4.8,
    separacionVertical: 0,
    relleno: 3.5,
    tamanoNumero: 12,
    tamanoDescripcion: 8.5,
    tamanoUbicacion: 7,
    lineasDescripcion: 4,
  },
  // Una etiqueta por página de 70 × 40 mm, para impresoras térmicas de etiquetas.
  individual: {
    etiqueta: 'Individual · impresora de etiquetas',
    descripcion: 'Una etiqueta de 70 × 40 mm por página.',
    pagina: [70, 40],
    columnas: 1,
    filas: 1,
    ancho: 70,
    alto: 40,
    margenIzquierdo: 0,
    margenSuperior: 0,
    separacionHorizontal: 0,
    separacionVertical: 0,
    relleno: 3,
    tamanoNumero: 10,
    tamanoDescripcion: 7,
    tamanoUbicacion: 6,
    lineasDescripcion: 4,
  },
};

export interface OpcionesEtiquetas {
  formato: FormatoEtiqueta;
  /** Posición (desde 1) de la primera etiqueta en la primera hoja, para reutilizar hojas ya usadas. */
  posicionInicial?: number;
  /** Agrega edificio y espacio debajo de la descripción. */
  incluirUbicacion?: boolean;
  /** Dibuja un contorno gris para recortar en papel normal. */
  dibujarBordes?: boolean;
}

const COLOR_TEXTO: [number, number, number] = [15, 23, 42];
const COLOR_SUAVE: [number, number, number] = [71, 85, 105];
const COLOR_BORDE: [number, number, number] = [203, 213, 225];
const TEXTO_INSTITUCION = 'UT de la Costa · Inventario';

/**
 * Texto que se codifica en el QR. Si el bien ya tiene un QR vinculado se usa ese;
 * si no, el número de inventario (o el interno). El escáner busca por los tres
 * campos, así que la etiqueta funciona sin vincular nada más.
 */
export function valorQrBien(bien: BienVista): string {
  return (bien.qrCodigo?.trim() || bien.numInventario?.trim() || bien.numInventarioInterno).trim();
}

export function numeroVisibleBien(bien: BienVista): string {
  return bien.numInventario?.trim() || bien.numInventarioInterno;
}

export function etiquetasPorPagina(formato: FormatoEtiqueta): number {
  const f = FORMATOS_ETIQUETA[formato];
  return f.columnas * f.filas;
}

/** Recorta el texto a un número de líneas que quepan en el ancho dado, con "..." al final. */
function ajustarLineas(doc: jsPDF, texto: string, ancho: number, maxLineas: number): string[] {
  const lineas = doc.splitTextToSize(texto.replace(/\s+/g, ' ').trim(), ancho) as string[];
  if (lineas.length <= maxLineas) return lineas;
  const visibles = lineas.slice(0, maxLineas);
  let ultima = visibles[maxLineas - 1];
  while (ultima.length > 0 && doc.getTextWidth(`${ultima}...`) > ancho) {
    ultima = ultima.slice(0, -1);
  }
  visibles[maxLineas - 1] = `${ultima.trimEnd()}...`;
  return visibles;
}

/** Reduce el tamaño de letra hasta que el texto quepa en una línea. */
function tamanoQueCabe(doc: jsPDF, texto: string, ancho: number, tamanoMaximo: number): number {
  let tamano = tamanoMaximo;
  doc.setFontSize(tamano);
  while (tamano > 5 && doc.getTextWidth(texto) > ancho) {
    tamano -= 0.5;
    doc.setFontSize(tamano);
  }
  return tamano;
}

function dibujarEtiqueta(
  doc: jsPDF,
  f: DefinicionFormato,
  x: number,
  y: number,
  bien: BienVista,
  qrDataUrl: string,
  opciones: OpcionesEtiquetas,
): void {
  if (opciones.dibujarBordes) {
    doc.setDrawColor(...COLOR_BORDE);
    doc.setLineWidth(0.2);
    doc.roundedRect(x + 0.3, y + 0.3, f.ancho - 0.6, f.alto - 0.6, 1.5, 1.5, 'S');
  }

  const lado = f.alto - f.relleno * 2;
  doc.addImage(qrDataUrl, 'PNG', x + f.relleno, y + f.relleno, lado, lado);

  const textoX = x + f.relleno * 2 + lado;
  const textoAncho = x + f.ancho - f.relleno - textoX;
  const factor = 0.3528; // puntos a milímetros
  let cursorY = y + f.relleno;

  // Institución
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...COLOR_SUAVE);
  const tamanoInstitucion = Math.max(5, f.tamanoUbicacion - 0.5);
  doc.setFontSize(tamanoInstitucion);
  cursorY += tamanoInstitucion * factor;
  doc.text(ajustarLineas(doc, TEXTO_INSTITUCION, textoAncho, 1), textoX, cursorY);

  // Número de inventario
  const numero = numeroVisibleBien(bien);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...COLOR_TEXTO);
  const tamanoNumero = tamanoQueCabe(doc, numero, textoAncho, f.tamanoNumero);
  cursorY += tamanoNumero * factor * 1.25;
  doc.text(numero, textoX, cursorY);

  // Descripción
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(f.tamanoDescripcion);
  const interlineado = f.tamanoDescripcion * factor * 1.15;
  const lineasDescripcion = ajustarLineas(doc, bien.descripcion, textoAncho, f.lineasDescripcion);
  cursorY += interlineado * 1.1;
  doc.text(lineasDescripcion, textoX, cursorY, { lineHeightFactor: 1.15 });
  cursorY += interlineado * (lineasDescripcion.length - 1);

  // Ubicación (opcional), pegada al borde inferior si cabe
  if (opciones.incluirUbicacion) {
    const ubicacion = [bien.edificioClave || bien.edificioNombre, bien.espacioClave || bien.espacioNombre]
      .filter(Boolean)
      .join(' · ');
    if (ubicacion) {
      doc.setFontSize(f.tamanoUbicacion);
      doc.setTextColor(...COLOR_SUAVE);
      const yUbicacion = y + f.alto - f.relleno;
      if (yUbicacion - f.tamanoUbicacion * factor > cursorY) {
        doc.text(ajustarLineas(doc, ubicacion, textoAncho, 1), textoX, yUbicacion);
      }
    }
  }
}

/**
 * Genera el PDF con una etiqueta por bien, en el orden recibido.
 * Devuelve un Blob listo para descargar o abrir en una pestaña.
 */
export async function generarPdfEtiquetasQR(
  bienes: BienVista[],
  opciones: OpcionesEtiquetas,
): Promise<Blob> {
  if (bienes.length === 0) {
    throw new Error('Selecciona al menos un bien para generar etiquetas.');
  }

  const [{ jsPDF }, { toDataURL }] = await Promise.all([import('jspdf'), import('qrcode')]);
  const f = FORMATOS_ETIQUETA[opciones.formato];
  const porPagina = f.columnas * f.filas;
  const inicio = Math.min(Math.max(Math.trunc(opciones.posicionInicial ?? 1), 1), porPagina) - 1;

  // Un QR por valor distinto (si dos bienes comparten código, se genera una vez).
  const qrPorValor = new Map<string, string>();
  for (const bien of bienes) {
    const valor = valorQrBien(bien);
    if (!valor) {
      throw new Error(`El bien "${bien.descripcion}" no tiene número de inventario ni QR para codificar.`);
    }
    if (!qrPorValor.has(valor)) {
      qrPorValor.set(
        valor,
        await toDataURL(valor, {
          errorCorrectionLevel: 'M',
          margin: 1,
          width: 300,
          color: { dark: '#000000', light: '#ffffff' },
        }),
      );
    }
  }

  const doc = new jsPDF({
    unit: 'mm',
    format: f.pagina,
    orientation: Array.isArray(f.pagina) && f.pagina[0] > f.pagina[1] ? 'landscape' : 'portrait',
    compress: true,
  });
  doc.setProperties({ title: 'Etiquetas QR de inventario', creator: 'Inventario UTC' });

  bienes.forEach((bien, indice) => {
    const posicion = inicio + indice;
    const enPagina = posicion % porPagina;
    if (indice > 0 && enPagina === 0) doc.addPage();
    const columna = enPagina % f.columnas;
    const fila = Math.floor(enPagina / f.columnas);
    const x = f.margenIzquierdo + columna * (f.ancho + f.separacionHorizontal);
    const y = f.margenSuperior + fila * (f.alto + f.separacionVertical);
    dibujarEtiqueta(doc, f, x, y, bien, qrPorValor.get(valorQrBien(bien)) as string, opciones);
  });

  return doc.output('blob');
}

export function nombreArchivoEtiquetas(bienes: BienVista[]): string {
  const fecha = new Date().toISOString().slice(0, 10);
  if (bienes.length === 1) {
    const numero = numeroVisibleBien(bienes[0]).replace(/[^\w-]+/g, '_');
    return `etiqueta-qr-${numero}-${fecha}.pdf`;
  }
  return `etiquetas-qr-${bienes.length}-bienes-${fecha}.pdf`;
}
