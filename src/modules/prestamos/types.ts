// Tipos del módulo Préstamos.
// Las "Fila*" describen lo que devuelve Supabase (solo las columnas que pedimos).
// Las "*Vista" son los datos ya combinados que usa la interfaz.

export type TipoPrestamo = 'administrativo' | 'entre_profesores';
export type EstadoPrestamo = 'pendiente' | 'activo' | 'devuelto' | 'vencido' | 'cancelado';
export type CondicionBien = 'usable' | 'sin_usar' | 'obsoleto' | 'necesita_cambio';
export type MotivoMovimiento = 'prestamo' | 'cambio_usuario' | 'revision' | 'reparacion' | 'otro';

export interface FilaUsuario {
  id: number;
  nombre: string;
  apellidos: string;
  activo: boolean | null;
  roles: { nombre: string; permisos: unknown } | null;
}

interface UsuarioBasico {
  id: number;
  nombre: string;
  apellidos: string;
}

interface EspacioConEdificio {
  id: number;
  nombre: string;
  edificios: { nombre: string } | null;
}

export interface FilaPrestamoBien {
  id: number;
  bien_id: number;
  cantidad: number | null;
  condicion_salida: string | null;
  condicion_retorno: string | null;
  observaciones: string | null;
  bienes: {
    id: number;
    num_inventario: string | null;
    num_inventario_interno: string;
    descripcion: string;
  } | null;
}

export interface FilaPrestamo {
  id: number;
  folio: string;
  tipo_prestamo: string;
  motivo_movimiento: string | null;
  solicitante_id: number;
  receptor_id: number | null;
  espacio_origen_id: number | null;
  espacio_destino_id: number | null;
  destino_externo: boolean | null;
  destino_descripcion: string | null;
  responsable_externo: string | null;
  descripcion_bienes: string | null;
  lugar_entrega: string | null;
  fecha_solicitud: string | null;
  fecha_prestamo: string | null;
  /** Fecha sin hora, formato AAAA-MM-DD */
  fecha_devolucion_est: string;
  fecha_devolucion_real: string | null;
  estado: string | null;
  observaciones: string | null;
  solicitante: UsuarioBasico | null;
  receptor: UsuarioBasico | null;
  origen: EspacioConEdificio | null;
  destino: EspacioConEdificio | null;
  prestamo_bienes: FilaPrestamoBien[];
}

export interface FilaEspacio {
  id: number;
  edificio_id: number;
  nombre: string;
  clave: string | null;
  activo: boolean | null;
  edificios: { nombre: string } | null;
}

/** Un bien con lo necesario para poder prestarlo */
export interface FilaBienPrestable {
  id: number;
  num_inventario: string | null;
  num_inventario_interno: string;
  descripcion: string;
  /** Condición actual del bien (usable, sin_usar, obsoleto, necesita_cambio) */
  estado: string | null;
  espacio_id: number | null;
  edificio_id: number;
  responsable_id: number | null;
  activo: boolean | null;
  dado_de_baja: boolean | null;
  perdido: boolean | null;
  espacios: { nombre: string } | null;
  edificios: { nombre: string } | null;
}

export interface FilaResguardoActivo {
  bien_id: number;
  usuario_id: number;
}

export interface DatosPrestamos {
  prestamos: FilaPrestamo[];
  usuarios: FilaUsuario[];
  bienes: FilaBienPrestable[];
  espacios: FilaEspacio[];
  /** Resguardos vigentes: de aquí sale el responsable al que regresa cada bien */
  resguardos: FilaResguardoActivo[];
}

export interface PrestamoBienVista {
  id: number;
  bienId: number;
  numInventario: string | null;
  numInventarioInterno: string;
  descripcion: string;
  cantidad: number;
  condicionSalida: string | null;
  condicionRetorno: string | null;
  observaciones: string | null;
}

/** Un préstamo con todos los datos listos para mostrar */
export interface PrestamoVista {
  id: number;
  folio: string;
  tipo: TipoPrestamo;
  motivo: string | null;
  /** Estado guardado en la base de datos */
  estado: EstadoPrestamo;
  /** Estado que se muestra: un préstamo "activo" con la fecha estimada vencida se muestra "vencido" */
  estadoEfectivo: EstadoPrestamo;
  solicitanteId: number;
  solicitanteNombre: string;
  receptorId: number | null;
  receptorNombre: string | null;
  origenId: number | null;
  origenTexto: string;
  destinoId: number | null;
  destinoTexto: string;
  destinoExterno: boolean;
  responsableExterno: string | null;
  descripcionBienes: string | null;
  lugarEntrega: string | null;
  fechaSolicitud: string | null;
  fechaPrestamo: string | null;
  fechaDevolucionEst: string;
  fechaDevolucionReal: string | null;
  observaciones: string | null;
  bienes: PrestamoBienVista[];
}

/** Qué puede hacer el usuario actual con los préstamos (según roles.permisos) */
export interface PermisosPrestamos {
  /** Préstamos entre profesores: todos, solo los propios, o ninguno */
  entreProfesores: 'todos' | 'propios' | 'ninguno';
  /** Préstamos administrativos: ver todos o ninguno */
  administrativos: boolean;
  /** Puede crear y gestionar préstamos administrativos (prestamos_externos = crud) */
  gestionaAdministrativos: boolean;
  /** Puede gestionar préstamos entre profesores (prestamos_entre_profesores = crud) */
  gestionaEntreProfesores: boolean;
  /** Puede registrar una solicitud entre profesores (create_view o crud) */
  puedeSolicitar: boolean;
}
