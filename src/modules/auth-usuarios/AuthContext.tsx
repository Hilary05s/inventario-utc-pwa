import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { supabase } from '../../config/supabase';
import {
  evaluarPermiso,
  extraerPermisosObjeto,
  normalizarRol,
  type EdificioAsignado,
  type UsuarioSesion,
} from './types';
import { AuthContext, type AuthContextValue } from './useAuth';
import { esErrorDeRed, estaSinConexion } from './offlineHelper';

const LOCAL_SESSION_KEY = 'inventario_utc_session_email';
const CACHED_PROFILE_KEY = 'inventario_utc_cached_profile';

function guardarPerfilCache(perfil: UsuarioSesion): void {
  try {
    localStorage.setItem(CACHED_PROFILE_KEY, JSON.stringify(perfil));
  } catch {
    // ignorar si localStorage no está disponible
  }
}

function leerPerfilCache(): UsuarioSesion | null {
  try {
    const raw = localStorage.getItem(CACHED_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UsuarioSesion;
    if (parsed && typeof parsed.id === 'number' && typeof parsed.email === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function limpiarPerfilCache(): void {
  try {
    localStorage.removeItem(CACHED_PROFILE_KEY);
  } catch {
    // ignorar
  }
}

async function sha256Hex(texto: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return '';
  const encoded = new TextEncoder().encode(texto);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function cargarPerfilCompletoPorEmail(
  email: string,
): Promise<{ perfil: UsuarioSesion | null; error?: string }> {
  const emailLimpio = email.trim().toLowerCase();

  const { data: usuarioData, error: usuarioError } = await supabase
    .from('usuarios')
    .select(
      `
      id,
      nombre,
      apellidos,
      email,
      puesto,
      telefono,
      activo,
      rol_id,
      roles (
        id,
        nombre,
        descripcion,
        permisos
      )
    `,
    )
    .ilike('email', emailLimpio)
    .maybeSingle();

  if (usuarioError) {
    return {
      perfil: null,
      error: `Error al consultar el perfil de usuario: ${usuarioError.message}`,
    };
  }

  if (!usuarioData) {
    return {
      perfil: null,
      error: 'No se encontró un registro en la tabla usuarios para este correo.',
    };
  }

  if (usuarioData.activo === false) {
    return {
      perfil: null,
      error: 'Tu cuenta se encuentra desactivada. Contacta al administrador.',
    };
  }

  const rolObj = Array.isArray(usuarioData.roles)
    ? usuarioData.roles[0]
    : usuarioData.roles;

  const { data: edificiosData, error: edificiosError } = await supabase
    .from('usuarios_edificios')
    .select(
      `
      id,
      activo,
      edificio_id,
      edificios (
        id,
        nombre,
        clave,
        direccion
      )
    `,
    )
    .eq('usuario_id', usuarioData.id)
    .neq('activo', false);

  if (edificiosError) {
    console.warn('No se pudieron cargar usuarios_edificios:', edificiosError.message);
  }

  const edificiosAsignados: EdificioAsignado[] = (edificiosData ?? [])
    .map((row) => {
      const ed = Array.isArray(row.edificios) ? row.edificios[0] : row.edificios;
      if (!ed) return null;
      return {
        asignacionId: row.id,
        edificioId: ed.id,
        nombre: ed.nombre,
        clave: ed.clave,
        direccion: ed.direccion,
      };
    })
    .filter((item): item is EdificioAsignado => item !== null);

  const perfil: UsuarioSesion = {
    id: usuarioData.id,
    nombre: usuarioData.nombre,
    apellidos: usuarioData.apellidos,
    email: usuarioData.email,
    puesto: usuarioData.puesto,
    telefono: usuarioData.telefono,
    activo: true,
    rolId: usuarioData.rol_id,
    rolNombre: rolObj?.nombre ?? 'Sin rol',
    permisos: extraerPermisosObjeto(rolObj?.permisos),
    edificiosAsignados,
    edificiosIds: edificiosAsignados.map((e) => e.edificioId),
  };

  return { perfil };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;

    const inicializar = async () => {
      try {
        // Si estamos sin internet, restaurar inmediatamente desde la caché local
        if (estaSinConexion()) {
          const cached = leerPerfilCache();
          if (!cancelled) setUsuario(cached);
          return;
        }

        // 1. Revisar sesión activa en Supabase Auth
        const { data: sessionData } = await supabase.auth.getSession();
        const authEmail = sessionData.session?.user?.email;

        if (authEmail) {
          const { perfil, error } = await cargarPerfilCompletoPorEmail(authEmail);
          if (cancelled) return;
          if (perfil) {
            guardarPerfilCache(perfil);
            setUsuario(perfil);
            return;
          }
          if (error && esErrorDeRed(new Error(error))) {
            const cached = leerPerfilCache();
            if (cached) {
              setUsuario(cached);
              return;
            }
          }
          await supabase.auth.signOut();
        }

        // 2. Respaldo: sesión local (cuando se valida contra tabla `usuarios`)
        const storedEmail = localStorage.getItem(LOCAL_SESSION_KEY);
        if (storedEmail) {
          const { perfil, error } = await cargarPerfilCompletoPorEmail(storedEmail);
          if (cancelled) return;
          if (perfil) {
            guardarPerfilCache(perfil);
            setUsuario(perfil);
            return;
          }
          if (error && esErrorDeRed(new Error(error))) {
            const cached = leerPerfilCache();
            if (cached) {
              setUsuario(cached);
              return;
            }
          }
          localStorage.removeItem(LOCAL_SESSION_KEY);
        }

        limpiarPerfilCache();
        if (!cancelled) setUsuario(null);
      } catch (err) {
        console.error('Error restaurando sesión:', err);
        if (esErrorDeRed(err)) {
          const cached = leerPerfilCache();
          if (!cancelled) {
            setUsuario(cached);
            return;
          }
        }
        if (!cancelled) setUsuario(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void inicializar();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        localStorage.removeItem(LOCAL_SESSION_KEY);
        limpiarPerfilCache();
        setUsuario(null);
      } else if (event === 'SIGNED_IN' && session?.user?.email) {
        void cargarPerfilCompletoPorEmail(session.user.email).then(({ perfil }) => {
          if (perfil) {
            guardarPerfilCache(perfil);
            setUsuario(perfil);
          }
        });
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const emailLimpio = email.trim().toLowerCase();
      if (!emailLimpio || !password) {
        return { ok: false, error: 'Ingresa tu correo y contraseña.' };
      }

      try {
        // 1. Intentar autenticación oficial con Supabase Auth
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
          email: emailLimpio,
          password,
        });

        if (!authError && authData.user?.email) {
          const { perfil, error: perfilError } = await cargarPerfilCompletoPorEmail(
            authData.user.email,
          );
          if (!perfil) {
            await supabase.auth.signOut();
            return { ok: false, error: perfilError ?? 'Perfil no encontrado.' };
          }
          localStorage.removeItem(LOCAL_SESSION_KEY);
          guardarPerfilCache(perfil);
          setUsuario(perfil);
          return { ok: true };
        }

        // 2. Respaldo: validar directamente contra la tabla `usuarios`
        const { data: userRow, error: tableError } = await supabase
          .from('usuarios')
          .select('id, email, password_hash, activo')
          .ilike('email', emailLimpio)
          .maybeSingle();

        if (tableError) {
          // Si la tabla usuarios está protegida contra lecturas anónimas (42501 / permission denied),
          // el login depende de Supabase Auth: devolver el error claro de credenciales.
          if (
            tableError.code === '42501' ||
            tableError.message.toLowerCase().includes('permission denied')
          ) {
            if (authError?.message.toLowerCase().includes('email not confirmed')) {
              return {
                ok: false,
                error: 'Tu correo aún no ha sido confirmado en Supabase Auth.',
              };
            }
            return { ok: false, error: 'Correo o contraseña incorrectos.' };
          }
          return {
            ok: false,
            error: `Error al conectar con la base de datos: ${tableError.message}`,
          };
        }

        if (!userRow) {
          return { ok: false, error: 'Correo o contraseña incorrectos.' };
        }

        if (userRow.activo === false) {
          return {
            ok: false,
            error: 'Tu cuenta se encuentra desactivada. Contacta al administrador.',
          };
        }

        const passwordHashSha256 = await sha256Hex(password);
        const passwordValido =
          userRow.password_hash === password ||
          (passwordHashSha256 !== '' && userRow.password_hash === passwordHashSha256);

        if (!passwordValido) {
          return { ok: false, error: 'Correo o contraseña incorrectos.' };
        }

        const { perfil, error: perfilError } = await cargarPerfilCompletoPorEmail(userRow.email);
        if (!perfil) {
          return { ok: false, error: perfilError ?? 'No se pudo cargar el perfil del usuario.' };
        }

        localStorage.setItem(LOCAL_SESSION_KEY, perfil.email);
        guardarPerfilCache(perfil);
        setUsuario(perfil);
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error inesperado al iniciar sesión.';
        return { ok: false, error: message };
      }
    },
    [],
  );

  const logout = useCallback(async () => {
    localStorage.removeItem(LOCAL_SESSION_KEY);
    limpiarPerfilCache();
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn('Error al cerrar sesión en Supabase Auth:', err);
    }
    setUsuario(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!usuario || estaSinConexion()) return;
    const { perfil } = await cargarPerfilCompletoPorEmail(usuario.email);
    if (perfil) {
      guardarPerfilCache(perfil);
      setUsuario(perfil);
    }
  }, [usuario]);

  const hasPermission = useCallback(
    (permiso: string | string[]): boolean => {
      if (!usuario) return false;
      const lista = Array.isArray(permiso) ? permiso : [permiso];
      return lista.some((p) => evaluarPermiso(usuario.permisos, usuario.rolNombre, p));
    },
    [usuario],
  );

  const hasRole = useCallback(
    (roles: string | string[]): boolean => {
      if (!usuario) return false;
      const actual = normalizarRol(usuario.rolNombre);
      const lista = (Array.isArray(roles) ? roles : [roles]).map(normalizarRol);
      return lista.includes(actual);
    },
    [usuario],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      usuario,
      rolNombre: usuario?.rolNombre ?? '',
      permisos: usuario?.permisos ?? {},
      edificiosAsignados: usuario?.edificiosAsignados ?? [],
      edificiosIds: usuario?.edificiosIds ?? [],
      loading,
      isAuthenticated: usuario !== null,
      login,
      logout,
      refreshProfile,
      hasPermission,
      hasRole,
    }),
    [usuario, loading, login, logout, refreshProfile, hasPermission, hasRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
