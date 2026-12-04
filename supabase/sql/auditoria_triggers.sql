-- =============================================================================
-- Auditoría automática: registra INSERT, UPDATE y DELETE en historial_auditoria
-- para las tablas bienes, prestamos, resguardos y usuarios.
--
-- Cómo aplicarlo: Supabase > SQL Editor > New query > pegar TODO este archivo > Run.
-- Se puede ejecutar varias veces: reemplaza la función y vuelve a crear los triggers.
-- Para quitarlo, ver la sección "DESHACER" al final.
--
-- Qué guarda cada registro:
--   tabla_afectada     nombre de la tabla (bienes, prestamos, resguardos, usuarios)
--   registro_id        id de la fila afectada
--   accion             INSERT, UPDATE o DELETE
--   datos_anteriores   la fila antes del cambio (null en INSERT)
--   datos_nuevos       la fila después del cambio (null en DELETE)
--   usuario_id         usuarios.id de quien hizo el cambio, buscado por el correo de la
--                      sesión de Supabase Auth. Queda en null si el cambio no viene de una
--                      sesión de Supabase Auth (por ejemplo, el acceso de respaldo contra la
--                      tabla usuarios, o cambios hechos desde el SQL Editor).
--   ip_origen          IP del cliente según el encabezado x-forwarded-for, si existe.
--   fecha_hora_registro  momento del cambio.
--
-- Decisiones:
--   * Un UPDATE que no cambia ningún valor no se registra.
--   * usuarios.password_hash NUNCA se copia: se guarda "[oculto]", o "[modificado]" en
--     datos_nuevos cuando la contraseña cambió.
--   * Si por algún motivo no se puede escribir el registro de auditoría, la operación
--     original NO se cancela: se emite un WARNING en el log de Postgres. Así una falla de
--     auditoría no impide prestar, devolver o editar bienes.
--   * La función es SECURITY DEFINER para poder escribir en historial_auditoria aunque el
--     usuario de la app no tenga permiso de escritura en esa tabla.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Función que escribe el registro
-- -----------------------------------------------------------------------------
create or replace function public.fn_registrar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_anteriores jsonb;
  v_nuevos     jsonb;
  v_registro   integer;
  v_email      text;
  v_usuario    integer;
  v_ip         text;
  v_cambio_pwd boolean;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    v_anteriores := to_jsonb(old);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    v_nuevos := to_jsonb(new);
  end if;

  -- Sin cambios reales: no se registra.
  if tg_op = 'UPDATE' and v_anteriores = v_nuevos then
    return null;
  end if;

  -- Nunca guardar contraseñas.
  if tg_table_name = 'usuarios' then
    v_cambio_pwd := tg_op = 'UPDATE'
      and (v_anteriores -> 'password_hash') is distinct from (v_nuevos -> 'password_hash');
    if v_anteriores ? 'password_hash' then
      v_anteriores := jsonb_set(v_anteriores, '{password_hash}', '"[oculto]"');
    end if;
    if v_nuevos ? 'password_hash' then
      v_nuevos := jsonb_set(
        v_nuevos,
        '{password_hash}',
        case when v_cambio_pwd then '"[modificado]"'::jsonb else '"[oculto]"'::jsonb end
      );
    end if;
  end if;

  v_registro := coalesce((v_nuevos ->> 'id'), (v_anteriores ->> 'id'))::integer;

  -- Quién: correo del JWT de Supabase Auth -> usuarios.id
  v_email := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email';
  if v_email is not null then
    select u.id into v_usuario
    from public.usuarios u
    where lower(u.email) = lower(v_email)
    order by u.id
    limit 1;
  end if;

  -- Desde dónde: primera IP de x-forwarded-for (la pone el proxy de Supabase).
  v_ip := nullif(
    trim(split_part(
      nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-forwarded-for',
      ',', 1
    )),
    ''
  );

  begin
    insert into public.historial_auditoria (
      tabla_afectada, registro_id, accion,
      datos_anteriores, datos_nuevos,
      usuario_id, ip_origen, fecha_hora_registro
    ) values (
      tg_table_name, v_registro, tg_op,
      v_anteriores, v_nuevos,
      v_usuario, v_ip, now()
    );
  exception when others then
    raise warning 'Auditoría: no se pudo registrar % en % (id %): %',
      tg_op, tg_table_name, v_registro, sqlerrm;
  end;

  return null; -- trigger AFTER: el valor de retorno se ignora
end;
$$;

comment on function public.fn_registrar_auditoria() is
  'Registra INSERT/UPDATE/DELETE en historial_auditoria. Ver supabase/sql/auditoria_triggers.sql.';

-- Nadie debe llamarla directamente; solo los triggers (que no necesitan este permiso).
revoke all on function public.fn_registrar_auditoria() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Triggers (uno por tabla)
-- -----------------------------------------------------------------------------
drop trigger if exists trg_auditoria_bienes on public.bienes;
create trigger trg_auditoria_bienes
  after insert or update or delete on public.bienes
  for each row execute function public.fn_registrar_auditoria();

drop trigger if exists trg_auditoria_prestamos on public.prestamos;
create trigger trg_auditoria_prestamos
  after insert or update or delete on public.prestamos
  for each row execute function public.fn_registrar_auditoria();

drop trigger if exists trg_auditoria_resguardos on public.resguardos;
create trigger trg_auditoria_resguardos
  after insert or update or delete on public.resguardos
  for each row execute function public.fn_registrar_auditoria();

drop trigger if exists trg_auditoria_usuarios on public.usuarios;
create trigger trg_auditoria_usuarios
  after insert or update or delete on public.usuarios
  for each row execute function public.fn_registrar_auditoria();

-- -----------------------------------------------------------------------------
-- 3. Índices para los filtros de la página de auditoría (tabla, usuario, fecha)
-- -----------------------------------------------------------------------------
create index if not exists idx_historial_auditoria_fecha
  on public.historial_auditoria (fecha_hora_registro desc, id desc);
create index if not exists idx_historial_auditoria_tabla_fecha
  on public.historial_auditoria (tabla_afectada, fecha_hora_registro desc);
create index if not exists idx_historial_auditoria_usuario_fecha
  on public.historial_auditoria (usuario_id, fecha_hora_registro desc);
create index if not exists idx_historial_auditoria_registro
  on public.historial_auditoria (tabla_afectada, registro_id);

commit;

-- =============================================================================
-- COMPROBAR (ejecutar aparte, después de aplicar)
-- =============================================================================
-- Triggers creados (deben salir 4):
--   select event_object_table as tabla, trigger_name, string_agg(event_manipulation, ', ') as eventos
--   from information_schema.triggers
--   where trigger_name like 'trg_auditoria_%'
--   group by 1, 2 order by 1;
--
-- Últimos registros:
--   select id, fecha_hora_registro, tabla_afectada, accion, registro_id, usuario_id
--   from public.historial_auditoria
--   order by id desc limit 20;

-- =============================================================================
-- OPCIONAL: proteger la tabla para que la app no pueda alterar el historial.
-- Los triggers siguen escribiendo porque la función es SECURITY DEFINER.
-- Revisar con el equipo antes de ejecutarlo (cambia permisos de la tabla).
-- =============================================================================
--   revoke insert, update, delete on public.historial_auditoria from anon, authenticated;

-- =============================================================================
-- DESHACER (quita triggers y función; NO borra los registros ya guardados)
-- =============================================================================
--   drop trigger if exists trg_auditoria_bienes     on public.bienes;
--   drop trigger if exists trg_auditoria_prestamos  on public.prestamos;
--   drop trigger if exists trg_auditoria_resguardos on public.resguardos;
--   drop trigger if exists trg_auditoria_usuarios   on public.usuarios;
--   drop function if exists public.fn_registrar_auditoria();
