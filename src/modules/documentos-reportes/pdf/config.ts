// Textos y colores de los reportes en PDF. Si el profesor o la universidad piden
// cambiar un color, un texto del pie o una firma, se hace AQUÍ y en ningún otro lugar.
// (Es una copia adaptada de la configuración del módulo de préstamos, para que este
// módulo siga siendo independiente.)

export const NOMBRE_INSTITUCION = 'Universidad Tecnológica de la Costa';
export const NOMBRE_SISTEMA = 'Sistema de Inventario';

/** Verde del logo de la universidad (RGB) */
export const COLOR_VERDE: [number, number, number] = [0, 146, 65];
export const COLOR_TEXTO: [number, number, number] = [30, 41, 59];
export const COLOR_SUAVE: [number, number, number] = [100, 116, 139];
export const COLOR_ETIQUETA: [number, number, number] = [241, 245, 249];
export const COLOR_LINEA: [number, number, number] = [148, 163, 184];
/** Fondo de las filas alternas en las tablas largas */
export const COLOR_FILA_ALTERNA: [number, number, number] = [248, 250, 252];

// --- Firmas -----------------------------------------------------------------
// Los reportes son informativos; si se pide que alguien los firme, se usan estos textos.
export const FIRMA_ELABORO = 'Elaboró';
export const FIRMA_REVISO = 'Revisó';
