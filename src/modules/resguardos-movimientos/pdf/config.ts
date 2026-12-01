// Textos y colores de los documentos PDF. Si el profesor o la universidad piden
// cambiar una firma, un título o un color, se hace AQUÍ y en ningún otro lugar.

export const NOMBRE_INSTITUCION = 'Universidad Tecnológica de la Costa';

/** Verde del logo de la universidad (RGB) */
export const COLOR_VERDE: [number, number, number] = [0, 146, 65];
export const COLOR_TEXTO: [number, number, number] = [30, 41, 59];
export const COLOR_SUAVE: [number, number, number] = [100, 116, 139];
export const COLOR_ETIQUETA: [number, number, number] = [241, 245, 249];
export const COLOR_LINEA: [number, number, number] = [148, 163, 184];

// --- Firmas -----------------------------------------------------------------
// Resguardo: firman el responsable y la secretaría/administración.
// Movimiento: firman el usuario relacionado y la secretaría/administración.
// Para agregar al director, por ejemplo, añade otro texto y úsalo en el PDF.
export const FIRMA_ADMINISTRACION = 'Secretaría / Administración';
export const FIRMA_RESGUARDO_RESPONSABLE = 'Responsable';
export const FIRMA_MOVIMIENTO_USUARIO = 'Usuario relacionado';