import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Edit3,
  FileBadge2,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '../../config/supabase';
import {
  encolarOperacionOffline,
  esErrorDeRed,
  estaSinConexion,
  formatearFechaCache,
  guardarCacheLocal,
  leerCacheLocal,
} from './offlineHelper';
import { useAuth } from './useAuth';
import {
  ProfesorIdentificadoresModal,
  type ProfesorBasico,
} from './ProfesorIdentificadoresModal';
import {
  esAdministrador,
  esProfesor,
  esSecretaria,
  type RolRow,
  type UsuarioConRol,
} from './types';

interface UsuarioFormState {
  nombre: string;
  apellidos: string;
  email: string;
  password: string;
  rolId: string;
  puesto: string;
  telefono: string;
  activo: boolean;
}

const EMPTY_FORM: UsuarioFormState = {
  nombre: '',
  apellidos: '',
  email: '',
  password: '',
  rolId: '',
  puesto: '',
  telefono: '',
  activo: true,
};

interface ContextoResumen {
  edificio: boolean;
  carrera: boolean;
}

interface UsuariosCacheSnapshot {
  mappedUsers: UsuarioConRol[];
  rolesList: RolRow[];
  mapPerfiles: Record<number, ContextoResumen>;
}

const CACHE_KEY_USUARIOS = 'usuarios_modulo_snapshot';

export function UsuariosPage() {
  const { usuario: usuarioActual, rolNombre } = useAuth();
  const isAdmin = esAdministrador(rolNombre);
  const isSecretaria = esSecretaria(rolNombre);

  const [usuarios, setUsuarios] = useState<UsuarioConRol[]>([]);
  const [roles, setRoles] = useState<RolRow[]>([]);
  const [perfilesMap, setPerfilesMap] = useState<Record<number, ContextoResumen>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [cacheInfo, setCacheInfo] = useState<string | null>(null);

  // Filtros
  const [busqueda, setBusqueda] = useState('');
  const [filtroRol, setFiltroRol] = useState<string>('todos');
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'activos' | 'inactivos'>('todos');

  // Modal Crear / Editar
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UsuarioConRol | null>(null);
  const [form, setForm] = useState<UsuarioFormState>(EMPTY_FORM);
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Modal Perfiles Duales Profesor
  const [profesorModalTarget, setProfesorModalTarget] = useState<ProfesorBasico | null>(null);

  // Confirmación activar/desactivar
  const [toggleTarget, setToggleTarget] = useState<UsuarioConRol | null>(null);
  const [toggling, setToggling] = useState(false);

  const mostrarToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const fetchDatos = useCallback(async (): Promise<
    UsuariosCacheSnapshot & { desdeCache: boolean; actualizadoEn: string | null }
  > => {
    if (estaSinConexion()) {
      const cached = await leerCacheLocal<UsuariosCacheSnapshot>(CACHE_KEY_USUARIOS);
      if (cached) {
        return { ...cached.datos, desdeCache: true, actualizadoEn: cached.actualizadoEn };
      }
      throw new Error('Sin conexión y sin copia local guardada de usuarios.');
    }

    try {
      const [usersRes, rolesRes, identRes] = await Promise.all([
        supabase
          .from('usuarios')
          .select('*, roles(*)')
          .order('apellidos', { ascending: true })
          .order('nombre', { ascending: true }),
        supabase.from('roles').select('*').order('nombre', { ascending: true }),
        supabase
          .from('profesor_identificadores')
          .select('usuario_id, contexto, activo')
          .neq('activo', false),
      ]);

      if (usersRes.error) throw new Error(usersRes.error.message);
      if (rolesRes.error) throw new Error(rolesRes.error.message);
      if (identRes.error) throw new Error(identRes.error.message);

      const mappedUsers: UsuarioConRol[] = (usersRes.data ?? []).map((u) => {
        const rolObj = Array.isArray(u.roles) ? u.roles[0] : u.roles;
        const { roles: _ignored, ...rest } = u;
        void _ignored;
        return {
          ...rest,
          rol: rolObj ?? null,
        };
      });

      const mapPerfiles: Record<number, ContextoResumen> = {};
      for (const row of identRes.data ?? []) {
        if (!mapPerfiles[row.usuario_id]) {
          mapPerfiles[row.usuario_id] = { edificio: false, carrera: false };
        }
        const ctx = row.contexto.toLowerCase();
        if (ctx === 'edificio') mapPerfiles[row.usuario_id].edificio = true;
        if (ctx === 'carrera') mapPerfiles[row.usuario_id].carrera = true;
      }

      const snapshot: UsuariosCacheSnapshot = {
        mappedUsers,
        rolesList: rolesRes.data ?? [],
        mapPerfiles,
      };
      const actualizadoEn = await guardarCacheLocal(CACHE_KEY_USUARIOS, snapshot);
      return { ...snapshot, desdeCache: false, actualizadoEn };
    } catch (err) {
      if (esErrorDeRed(err)) {
        const cached = await leerCacheLocal<UsuariosCacheSnapshot>(CACHE_KEY_USUARIOS);
        if (cached) {
          return { ...cached.datos, desdeCache: true, actualizadoEn: cached.actualizadoEn };
        }
      }
      throw err;
    }
  }, []);

  const cargarDatos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { mappedUsers, rolesList, mapPerfiles, desdeCache, actualizadoEn } =
        await fetchDatos();
      setUsuarios(mappedUsers);
      setRoles(rolesList);
      setPerfilesMap(mapPerfiles);
      setCacheInfo(desdeCache ? actualizadoEn : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar los usuarios.');
    } finally {
      setLoading(false);
    }
  }, [fetchDatos]);

  useEffect(() => {
    let cancelled = false;
    fetchDatos()
      .then(({ mappedUsers, rolesList, mapPerfiles, desdeCache, actualizadoEn }) => {
        if (cancelled) return;
        setUsuarios(mappedUsers);
        setRoles(rolesList);
        setPerfilesMap(mapPerfiles);
        setCacheInfo(desdeCache ? actualizadoEn : null);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Error al cargar los usuarios.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchDatos]);

  // Roles permitidos en el formulario según la regla de negocio
  const rolesPermitidos = useMemo(() => {
    if (isAdmin) return roles;
    if (isSecretaria) return roles.filter((r) => esProfesor(r.nombre));
    return [];
  }, [roles, isAdmin, isSecretaria]);

  const puedeGestionarUsuario = useCallback(
    (target: UsuarioConRol): boolean => {
      if (isAdmin) return true;
      if (isSecretaria) return esProfesor(target.rol?.nombre);
      return false;
    },
    [isAdmin, isSecretaria],
  );

  const puedeCrearUsuarios = isAdmin || isSecretaria;

  const usuariosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return usuarios.filter((u) => {
      if (filtroRol !== 'todos' && String(u.rol_id ?? '') !== filtroRol) {
        return false;
      }
      const estaActivo = u.activo !== false;
      if (filtroEstado === 'activos' && !estaActivo) return false;
      if (filtroEstado === 'inactivos' && estaActivo) return false;

      if (!q) return true;
      const texto = `${u.nombre} ${u.apellidos} ${u.email} ${u.puesto ?? ''}`.toLowerCase();
      return texto.includes(q);
    });
  }, [usuarios, busqueda, filtroRol, filtroEstado]);

  const abrirModalCrear = () => {
    setEditingUser(null);
    setFormError(null);
    const defaultRolId =
      isSecretaria && rolesPermitidos.length > 0 ? String(rolesPermitidos[0].id) : '';
    setForm({
      ...EMPTY_FORM,
      rolId: defaultRolId,
    });
    setFormModalOpen(true);
  };

  const abrirModalEditar = (u: UsuarioConRol) => {
    if (!puedeGestionarUsuario(u)) return;
    setEditingUser(u);
    setFormError(null);
    setForm({
      nombre: u.nombre,
      apellidos: u.apellidos,
      email: u.email,
      password: '',
      rolId: u.rol_id ? String(u.rol_id) : '',
      puesto: u.puesto ?? '',
      telefono: u.telefono ?? '',
      activo: u.activo !== false,
    });
    setFormModalOpen(true);
  };

  const handleGuardarUsuario = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    const rolSeleccionado = rolesPermitidos.find((r) => String(r.id) === form.rolId);
    if (!rolSeleccionado) {
      setFormError('Selecciona un rol válido.');
      return;
    }

    if (isSecretaria && !esProfesor(rolSeleccionado.nombre)) {
      setFormError('Como Secretaria solo puedes gestionar usuarios con rol Profesor.');
      return;
    }

    if (!editingUser && form.password.trim().length < 6) {
      setFormError('La contraseña inicial debe tener al menos 6 caracteres.');
      return;
    }

    setSavingForm(true);
    try {
      const emailLimpio = form.email.trim().toLowerCase();

      if (editingUser) {
        const updatePayload: {
          nombre: string;
          apellidos: string;
          email: string;
          rol_id: number;
          puesto: string | null;
          telefono: string | null;
          activo: boolean;
          password_hash?: string;
        } = {
          nombre: form.nombre.trim(),
          apellidos: form.apellidos.trim(),
          email: emailLimpio,
          rol_id: rolSeleccionado.id,
          puesto: form.puesto.trim() || null,
          telefono: form.telefono.trim() || null,
          activo: form.activo,
        };

        if (form.password.trim().length > 0) {
          updatePayload.password_hash = form.password.trim();
        }

        if (estaSinConexion()) {
          await encolarOperacionOffline({
            tabla: 'usuarios',
            accion: 'UPDATE',
            targetId: editingUser.id,
            payload: updatePayload,
            resumen: `Actualizar usuario ${updatePayload.nombre} ${updatePayload.apellidos}`,
          });
          const nextUsers = usuarios.map((u) =>
            u.id === editingUser.id ? { ...u, ...updatePayload, rol: rolSeleccionado } : u,
          );
          setUsuarios(nextUsers);
          await guardarCacheLocal(CACHE_KEY_USUARIOS, {
            mappedUsers: nextUsers,
            rolesList: roles,
            mapPerfiles: perfilesMap,
          });
          setFormModalOpen(false);
          mostrarToast('Usuario actualizado en modo sin conexión (pendiente de sincronizar).');
          return;
        }

        const { error: updError } = await supabase
          .from('usuarios')
          .update(updatePayload)
          .eq('id', editingUser.id);

        if (updError) throw new Error(updError.message);

        setFormModalOpen(false);
        await cargarDatos();
        mostrarToast('Usuario actualizado correctamente.');
      } else {
        const insertPayload = {
          nombre: form.nombre.trim(),
          apellidos: form.apellidos.trim(),
          email: emailLimpio,
          password_hash: form.password.trim(),
          rol_id: rolSeleccionado.id,
          puesto: form.puesto.trim() || null,
          telefono: form.telefono.trim() || null,
          activo: form.activo,
        };

        if (estaSinConexion()) {
          await encolarOperacionOffline({
            tabla: 'usuarios',
            accion: 'INSERT',
            payload: insertPayload,
            resumen: `Crear usuario ${insertPayload.nombre} ${insertPayload.apellidos}`,
          });
          const tempUser: UsuarioConRol = {
            id: -Date.now(),
            nombre: insertPayload.nombre,
            apellidos: insertPayload.apellidos,
            email: insertPayload.email,
            password_hash: insertPayload.password_hash,
            rol_id: insertPayload.rol_id,
            puesto: insertPayload.puesto,
            telefono: insertPayload.telefono,
            activo: insertPayload.activo,
            creado_en: new Date().toISOString(),
            actualizado_en: new Date().toISOString(),
            fecha_hora_registro: new Date().toISOString(),
            rol: rolSeleccionado,
          };
          const nextUsers = [...usuarios, tempUser];
          setUsuarios(nextUsers);
          await guardarCacheLocal(CACHE_KEY_USUARIOS, {
            mappedUsers: nextUsers,
            rolesList: roles,
            mapPerfiles: perfilesMap,
          });
          setFormModalOpen(false);
          mostrarToast('Usuario guardado en modo sin conexión (se sincronizará al volver internet).');
          return;
        }

        const { data: created, error: insError } = await supabase
          .from('usuarios')
          .insert(insertPayload)
          .select('id, nombre, apellidos, email')
          .single();

        if (insError || !created) {
          throw new Error(insError?.message ?? 'No se pudo registrar el usuario.');
        }

        setFormModalOpen(false);
        await cargarDatos();
        mostrarToast('Usuario creado correctamente.');

        // Si el nuevo usuario es Profesor, abrir automáticamente el modal de Perfiles Duales y Folios SIIA
        if (esProfesor(rolSeleccionado.nombre)) {
          setProfesorModalTarget({
            id: created.id,
            nombre: created.nombre,
            apellidos: created.apellidos,
            email: created.email,
          });
        }
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error al guardar el usuario.');
    } finally {
      setSavingForm(false);
    }
  };

  const confirmarToggleActivo = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      const nuevoEstado = toggleTarget.activo === false;

      if (estaSinConexion()) {
        await encolarOperacionOffline({
          tabla: 'usuarios',
          accion: 'UPDATE',
          targetId: toggleTarget.id,
          payload: { activo: nuevoEstado },
          resumen: `${nuevoEstado ? 'Activar' : 'Desactivar'} usuario ${toggleTarget.nombre}`,
        });
        const nextUsers = usuarios.map((u) =>
          u.id === toggleTarget.id ? { ...u, activo: nuevoEstado } : u,
        );
        setUsuarios(nextUsers);
        await guardarCacheLocal(CACHE_KEY_USUARIOS, {
          mappedUsers: nextUsers,
          rolesList: roles,
          mapPerfiles: perfilesMap,
        });
        setToggleTarget(null);
        mostrarToast(
          `Estado de ${toggleTarget.nombre} guardado sin conexión (pendiente de sincronizar).`,
        );
        return;
      }

      const { error: updError } = await supabase
        .from('usuarios')
        .update({ activo: nuevoEstado })
        .eq('id', toggleTarget.id);

      if (updError) throw new Error(updError.message);

      setToggleTarget(null);
      await cargarDatos();
      mostrarToast(
        nuevoEstado
          ? `Usuario ${toggleTarget.nombre} activado.`
          : `Usuario ${toggleTarget.nombre} desactivado.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado del usuario.');
      setToggleTarget(null);
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Gestión de Usuarios</h1>
          <p className="mt-1 text-sm text-slate-500">
            {isAdmin
              ? 'Administra todos los usuarios, roles y perfiles duales de profesores.'
              : isSecretaria
                ? 'Como Secretaria puedes registrar y gestionar usuarios con rol Profesor y sus folios SIIA.'
                : 'Consulta el directorio de usuarios del sistema.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void cargarDatos()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>
          {puedeCrearUsuarios && (
            <button
              type="button"
              onClick={abrirModalCrear}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              <span>{isSecretaria ? 'Nuevo Profesor' : 'Nuevo Usuario'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Notificaciones */}
      {cacheInfo && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          Mostrando copia local de usuarios (guardada: {formatearFechaCache(cacheInfo)}).
        </div>
      )}

      {toast && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Barra de filtros */}
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, correo o puesto..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
          />
        </div>

        <select
          value={filtroRol}
          onChange={(e) => setFiltroRol(e.target.value)}
          aria-label="Filtrar por rol"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
        >
          <option value="todos">Todos los roles</option>
          {roles.map((r) => (
            <option key={r.id} value={String(r.id)}>
              {r.nombre}
            </option>
          ))}
        </select>

        <select
          value={filtroEstado}
          onChange={(e) => setFiltroEstado(e.target.value as 'todos' | 'activos' | 'inactivos')}
          aria-label="Filtrar por estado"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
        >
          <option value="todos">Todos los estados</option>
          <option value="activos">Solo activos</option>
          <option value="inactivos">Solo inactivos</option>
        </select>
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-slate-500">
            <Loader2 className="h-7 w-7 animate-spin" />
            <p className="text-sm">Cargando usuarios...</p>
          </div>
        ) : usuariosFiltrados.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-slate-500">
            <Users className="h-10 w-10 text-slate-300" />
            <p className="text-sm font-medium text-slate-700">No se encontraron usuarios</p>
            <p className="text-xs text-slate-500">
              Ajusta los filtros o registra un nuevo usuario para comenzar.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Usuario</th>
                  <th className="px-4 py-3">Rol</th>
                  <th className="hidden px-4 py-3 md:table-cell">Puesto / Teléfono</th>
                  <th className="px-4 py-3">Perfiles SIIA</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usuariosFiltrados.map((u) => {
                  const activo = u.activo !== false;
                  const esProf = esProfesor(u.rol?.nombre);
                  const gestionable = puedeGestionarUsuario(u);
                  const esMismoUsuario = usuarioActual?.id === u.id;
                  const perfil = perfilesMap[u.id] ?? { edificio: false, carrera: false };
                  const contextosCompletos =
                    (perfil.edificio ? 1 : 0) + (perfil.carrera ? 1 : 0);

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {u.nombre} {u.apellidos}
                        </div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {u.rol?.nombre ?? 'Sin rol'}
                        </span>
                      </td>
                      <td className="hidden px-4 py-3 text-xs text-slate-600 md:table-cell">
                        <div>{u.puesto || '—'}</div>
                        {u.telefono && <div className="text-slate-400">{u.telefono}</div>}
                      </td>
                      <td className="px-4 py-3">
                        {esProf ? (
                          <button
                            type="button"
                            onClick={() =>
                              setProfesorModalTarget({
                                id: u.id,
                                nombre: u.nombre,
                                apellidos: u.apellidos,
                                email: u.email,
                              })
                            }
                            disabled={!gestionable}
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                              contextosCompletos === 2
                                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100'
                                : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200 hover:bg-amber-100'
                            } disabled:cursor-not-allowed disabled:opacity-60`}
                            title="Configurar contextos Edificio y Carrera + Folios SIIA"
                          >
                            {contextosCompletos === 2 ? (
                              <BadgeCheck className="h-3.5 w-3.5" />
                            ) : (
                              <FileBadge2 className="h-3.5 w-3.5" />
                            )}
                            <span>{contextosCompletos}/2 contextos</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">No aplica</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            activo
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {activo ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {gestionable && (
                            <>
                              <button
                                type="button"
                                onClick={() => abrirModalEditar(u)}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                                title="Editar usuario"
                                aria-label={`Editar a ${u.nombre}`}
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                disabled={esMismoUsuario}
                                onClick={() => setToggleTarget(u)}
                                className={`rounded-lg border p-1.5 transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                  activo
                                    ? 'border-red-200 text-red-600 hover:bg-red-50'
                                    : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                                }`}
                                title={
                                  esMismoUsuario
                                    ? 'No puedes desactivar tu propia cuenta'
                                    : activo
                                      ? 'Desactivar usuario'
                                      : 'Activar usuario'
                                }
                                aria-label={activo ? 'Desactivar usuario' : 'Activar usuario'}
                              >
                                <Power className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          {!gestionable && (
                            <span className="text-xs text-slate-400">Solo lectura</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Alta / Edición de Usuario */}
      {formModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <UserPlus className="h-5 w-5 text-slate-700" />
                <h2 className="text-lg font-semibold text-slate-900">
                  {editingUser ? 'Editar usuario' : 'Registrar usuario'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleGuardarUsuario} className="space-y-4 p-6">
              {formError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nombre(s) *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.nombre}
                    onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Apellidos *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.apellidos}
                    onChange={(e) => setForm({ ...form, apellidos: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Correo institucional *
                </label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="nombre@utdelacosta.edu.mx"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {editingUser ? 'Nueva contraseña (opcional)' : 'Contraseña inicial *'}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  minLength={editingUser ? undefined : 6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder={editingUser ? 'Dejar vacío para mantener la actual' : 'Mínimo 6 caracteres'}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Rol *</label>
                <select
                  required
                  value={form.rolId}
                  onChange={(e) => setForm({ ...form, rolId: e.target.value })}
                  disabled={isSecretaria && rolesPermitidos.length === 1}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none disabled:bg-slate-100"
                >
                  <option value="">Selecciona un rol...</option>
                  {rolesPermitidos.map((r) => (
                    <option key={r.id} value={String(r.id)}>
                      {r.nombre}
                    </option>
                  ))}
                </select>
                {isSecretaria && (
                  <p className="mt-1 text-xs text-slate-500">
                    Tu rol de Secretaria solo permite asignar el rol Profesor.
                  </p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Puesto</label>
                  <input
                    type="text"
                    value={form.puesto}
                    onChange={(e) => setForm({ ...form, puesto: e.target.value })}
                    placeholder="Ej. PTC, Técnico Docente"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Teléfono</label>
                  <input
                    type="tel"
                    value={form.telefono}
                    onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                    placeholder="Ej. 3231234567"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.activo}
                  onChange={(e) => setForm({ ...form, activo: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <span>Usuario activo</span>
              </label>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setFormModalOpen(false)}
                  disabled={savingForm}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {savingForm && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingUser ? 'Guardar cambios' : 'Crear usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmación Activar / Desactivar */}
      {toggleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-3 flex items-center gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-full ${
                  toggleTarget.activo !== false
                    ? 'bg-amber-50 text-amber-600'
                    : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">
                {toggleTarget.activo !== false ? 'Desactivar usuario' : 'Reactivar usuario'}
              </h3>
            </div>

            <p className="text-sm text-slate-600">
              ¿Deseas {toggleTarget.activo !== false ? 'desactivar' : 'activar'} a{' '}
              <span className="font-semibold text-slate-900">
                {toggleTarget.nombre} {toggleTarget.apellidos}
              </span>
              ?
            </p>

            {toggleTarget.activo !== false && esProfesor(toggleTarget.rol?.nombre) && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <strong>Aviso importante:</strong> Al desactivar a un Profesor, el trigger de la
                base de datos liberará automáticamente todos los bienes que tenga en resguardo.
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={toggling}
                onClick={() => setToggleTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={toggling}
                onClick={() => void confirmarToggleActivo()}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60 ${
                  toggleTarget.activo !== false
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {toggling && <Loader2 className="h-4 w-4 animate-spin" />}
                {toggleTarget.activo !== false ? 'Sí, desactivar' : 'Sí, activar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Perfiles Duales y Folios SIIA */}
      <ProfesorIdentificadoresModal
        isOpen={profesorModalTarget !== null}
        profesor={profesorModalTarget}
        onClose={() => setProfesorModalTarget(null)}
        onSaved={() => {
          void cargarDatos();
          mostrarToast('Perfiles duales y folios SIIA actualizados.');
        }}
      />
    </div>
  );
}
