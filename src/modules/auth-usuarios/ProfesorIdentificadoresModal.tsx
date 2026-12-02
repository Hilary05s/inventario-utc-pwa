import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  GraduationCap,
  Info,
  Loader2,
  Save,
  X,
} from 'lucide-react';
import { supabase } from '../../config/supabase';
import type { AdscripcionRow, ContextoProfesor } from './types';

export interface ProfesorBasico {
  id: number;
  nombre: string;
  apellidos: string;
  email: string;
}

interface ContextoFormState {
  identificadorId: number | null;
  folioSiiaId: number | null;
  numProfesor: string;
  adscripcionId: string;
  folioSiia: string;
}

const EMPTY_CONTEXTO: ContextoFormState = {
  identificadorId: null,
  folioSiiaId: null,
  numProfesor: '',
  adscripcionId: '',
  folioSiia: '',
};

interface ProfesorIdentificadoresModalProps {
  isOpen: boolean;
  profesor: ProfesorBasico | null;
  onClose: () => void;
  onSaved?: () => void;
}

export function ProfesorIdentificadoresModal({
  isOpen,
  profesor,
  onClose,
  onSaved,
}: ProfesorIdentificadoresModalProps) {
  const [adscripciones, setAdscripciones] = useState<AdscripcionRow[]>([]);
  const [edificioCtx, setEdificioCtx] = useState<ContextoFormState>(EMPTY_CONTEXTO);
  const [carreraCtx, setCarreraCtx] = useState<ContextoFormState>(EMPTY_CONTEXTO);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !profesor) return;

    let cancelled = false;
    const cargarDatos = async () => {
      setLoading(true);
      setError(null);
      setSuccessMsg(null);
      setEdificioCtx(EMPTY_CONTEXTO);
      setCarreraCtx(EMPTY_CONTEXTO);

      try {
        const [adsRes, identRes, foliosRes] = await Promise.all([
          supabase
            .from('adscripciones')
            .select('*')
            .neq('activo', false)
            .order('clave', { ascending: true }),
          supabase
            .from('profesor_identificadores')
            .select('*')
            .eq('usuario_id', profesor.id),
          supabase
            .from('folios_siia')
            .select('*')
            .eq('usuario_id', profesor.id),
        ]);

        if (cancelled) return;

        if (adsRes.error) throw new Error(`Error cargando adscripciones: ${adsRes.error.message}`);
        if (identRes.error)
          throw new Error(`Error cargando identificadores: ${identRes.error.message}`);
        if (foliosRes.error)
          throw new Error(`Error cargando folios SIIA: ${foliosRes.error.message}`);

        setAdscripciones(adsRes.data ?? []);

        const identList = identRes.data ?? [];
        const foliosList = foliosRes.data ?? [];

        const mapContexto = (ctx: ContextoProfesor): ContextoFormState => {
          const ident = identList.find((i) => i.contexto.toLowerCase() === ctx);
          const folioByIdent = ident
            ? foliosList.find((f) => f.id === ident.folio_siia_id)
            : undefined;
          const folioByCtx = foliosList.find((f) => f.contexto.toLowerCase() === ctx);
          const folioRow = folioByIdent ?? folioByCtx;

          return {
            identificadorId: ident?.id ?? null,
            folioSiiaId: folioRow?.id ?? null,
            numProfesor: ident ? String(ident.num_profesor) : '',
            adscripcionId: ident ? String(ident.adscripcion_id) : '',
            folioSiia: folioRow?.folio ?? '',
          };
        };

        setEdificioCtx(mapContexto('edificio'));
        setCarreraCtx(mapContexto('carrera'));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Error al cargar los perfiles duales.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void cargarDatos();
    return () => {
      cancelled = true;
    };
  }, [isOpen, profesor]);

  if (!isOpen || !profesor) return null;

  const guardarContexto = async (
    usuarioId: number,
    contexto: ContextoProfesor,
    state: ContextoFormState,
  ) => {
    const numProf = Number(state.numProfesor);
    const adscripcionId = Number(state.adscripcionId);
    const folioLimpio = state.folioSiia.trim();

    if (!Number.isInteger(numProf) || numProf <= 0) {
      throw new Error(`El número de profesor en contexto "${contexto}" debe ser un entero positivo.`);
    }
    if (!adscripcionId) {
      throw new Error(`Selecciona una adscripción para el contexto "${contexto}".`);
    }
    if (!folioLimpio) {
      throw new Error(`Ingresa el folio SIIA para el contexto "${contexto}".`);
    }

    // 1. Guardar o actualizar en folios_siia
    let folioSiiaId = state.folioSiiaId;
    if (folioSiiaId) {
      const { error: updFolioError } = await supabase
        .from('folios_siia')
        .update({
          folio: folioLimpio,
          contexto,
          activo: true,
        })
        .eq('id', folioSiiaId);

      if (updFolioError) {
        throw new Error(`Error actualizando folio SIIA (${contexto}): ${updFolioError.message}`);
      }
    } else {
      const { data: newFolio, error: insFolioError } = await supabase
        .from('folios_siia')
        .insert({
          usuario_id: usuarioId,
          contexto,
          folio: folioLimpio,
          activo: true,
        })
        .select('id')
        .single();

      if (insFolioError || !newFolio) {
        throw new Error(
          `Error registrando folio SIIA (${contexto}): ${insFolioError?.message ?? 'sin respuesta'}`,
        );
      }
      folioSiiaId = newFolio.id;
    }

    // 2. Guardar o actualizar en profesor_identificadores
    if (state.identificadorId) {
      const { error: updIdentError } = await supabase
        .from('profesor_identificadores')
        .update({
          num_profesor: numProf,
          adscripcion_id: adscripcionId,
          folio_siia_id: folioSiiaId,
          contexto,
          activo: true,
        })
        .eq('id', state.identificadorId);

      if (updIdentError) {
        throw new Error(
          `Error actualizando identificador (${contexto}): ${updIdentError.message}`,
        );
      }
    } else {
      const { error: insIdentError } = await supabase.from('profesor_identificadores').insert({
        usuario_id: usuarioId,
        contexto,
        num_profesor: numProf,
        adscripcion_id: adscripcionId,
        folio_siia_id: folioSiiaId,
        activo: true,
      });

      if (insIdentError) {
        throw new Error(
          `Error registrando identificador (${contexto}): ${insIdentError.message}`,
        );
      }
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSaving(true);

    try {
      await guardarContexto(profesor.id, 'edificio', edificioCtx);
      await guardarContexto(profesor.id, 'carrera', carreraCtx);

      setSuccessMsg('Perfiles duales y folios SIIA guardados correctamente.');
      onSaved?.();
      setTimeout(() => {
        onClose();
      }, 600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar los perfiles del profesor.');
    } finally {
      setSaving(false);
    }
  };

  const renderContextCard = (
    titulo: string,
    subtitulo: string,
    contexto: ContextoProfesor,
    state: ContextoFormState,
    setState: (next: ContextoFormState) => void,
    icon: React.ReactNode,
  ) => {
    const completo = Boolean(state.identificadorId && state.folioSiiaId);
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="mb-4 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-slate-800 shadow-xs ring-1 ring-slate-200">
              {icon}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{titulo}</h3>
              <p className="text-xs text-slate-500">{subtitulo}</p>
            </div>
          </div>
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
              completo
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
            }`}
          >
            {completo ? 'Registrado' : 'Pendiente'}
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <label
              htmlFor={`num-prof-${contexto}`}
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Número de Profesor *
            </label>
            <input
              id={`num-prof-${contexto}`}
              type="number"
              min={1}
              required
              value={state.numProfesor}
              onChange={(e) => setState({ ...state, numProfesor: e.target.value })}
              placeholder="Ej. 1045"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor={`adscripcion-${contexto}`}
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Adscripción *
            </label>
            <select
              id={`adscripcion-${contexto}`}
              required
              value={state.adscripcionId}
              onChange={(e) => setState({ ...state, adscripcionId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
            >
              <option value="">Selecciona una adscripción...</option>
              {adscripciones.map((ads) => (
                <option key={ads.id} value={ads.id}>
                  {ads.clave} - {ads.descripcion}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`folio-siia-${contexto}`}
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Folio SIIA ({contexto}) *
            </label>
            <input
              id={`folio-siia-${contexto}`}
              type="text"
              required
              value={state.folioSiia}
              onChange={(e) => setState({ ...state, folioSiia: e.target.value })}
              placeholder={contexto === 'edificio' ? 'Ej. SIIA-ED-001' : 'Ej. SIIA-CA-001'}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Perfiles Duales y Folios SIIA
            </h2>
            <p className="text-sm text-slate-500">
              {profesor.nombre} {profesor.apellidos} ({profesor.email})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Cerrar modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Todo profesor requiere capturar ambos contextos obligatorios (<strong>Edificio</strong>{' '}
              y <strong>Carrera</strong>) con su número de profesor, adscripción y folio SIIA para
              poder recibir bienes en resguardo.
            </p>
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-slate-500">
              <Loader2 className="h-7 w-7 animate-spin" />
              <p className="text-sm">Cargando identificadores y adscripciones...</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                {renderContextCard(
                  'Contexto Edificio',
                  "contexto = 'edificio'",
                  'edificio',
                  edificioCtx,
                  setEdificioCtx,
                  <Building2 className="h-4 w-4" />,
                )}
                {renderContextCard(
                  'Contexto Carrera',
                  "contexto = 'carrera'",
                  'carrera',
                  carreraCtx,
                  setCarreraCtx,
                  <GraduationCap className="h-4 w-4" />,
                )}
              </div>

              {adscripciones.length === 0 && (
                <p className="text-xs text-amber-700">
                  No se encontraron adscripciones activas en la base de datos. Regístralas primero
                  en el módulo de Catálogos y Estructura.
                </p>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || adscripciones.length === 0}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {saving ? 'Guardando...' : 'Guardar ambos contextos'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
