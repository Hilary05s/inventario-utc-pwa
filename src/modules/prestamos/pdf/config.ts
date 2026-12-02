// Textos y colores de los PDF de préstamo y devolución. Si el profesor o la universidad
// piden cambiar una firma, un título o un color, se hace AQUÍ y en ningún otro lugar.
// (Es una copia adaptada de la configuración del módulo de resguardos, para que este
// módulo siga siendo independiente.)

export const NOMBRE_INSTITUCION = 'Universidad Tecnológica de la Costa';

/** Verde del logo de la universidad (RGB) */
export const COLOR_VERDE: [number, number, number] = [0, 146, 65];
export const COLOR_TEXTO: [number, number, number] = [30, 41, 59];
export const COLOR_SUAVE: [number, number, number] = [100, 116, 139];
export const COLOR_ETIQUETA: [number, number, number] = [241, 245, 249];
export const COLOR_LINEA: [number, number, number] = [148, 163, 184];

// --- Títulos ----------------------------------------------------------------
export const TITULO_PRESTAMO = 'PRÉSTAMO DE BIENES';
export const TITULO_DEVOLUCION = 'DEVOLUCIÓN DE BIENES PRESTADOS';

// --- Firmas -----------------------------------------------------------------
// Préstamo y devolución: firman el solicitante y la secretaría/administración.
// Si el préstamo es ENTRE PROFESORES, se agrega una tercera firma: el profesor
// responsable del bien (el dueño del resguardo).
export const FIRMA_SOLICITANTE = 'Solicitante';
export const FIRMA_ADMINISTRACION = 'Secretaría / Administración';
export const FIRMA_PROFESOR_RESPONSABLE = 'Profesor responsable del bien';
