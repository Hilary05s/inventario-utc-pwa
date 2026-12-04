import { useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { AlertTriangle, ArrowRight, Camera, ImageOff, Link2, Loader2, Nfc, PenLine, Search, WifiOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { esAdministrador, esSecretaria } from '../../auth-usuarios/types';
import { useAuth } from '../../auth-usuarios/useAuth';
import { InsigniaEstadoBien, InsigniaEstadoFisico } from '../../inventario/components/InsigniasBien';
import { ModalReportarPerdida } from '../../inventario/components/ModalReportarPerdida';
import { useInventario } from '../../inventario/hooks/useInventario';
import { vincularCodigoBien } from '../../inventario/services/inventarioService';
import type { BienVista } from '../../inventario/types';
import { normalizarTexto } from '../../inventario/utils';
import { validarCodigoDisponible } from '../services/validarCodigo';

type CampoCodigo = 'qr_codigo' | 'codigo_barras' | 'nfc_uid';
type LectorEvento = { serialNumber?: string; message?: { records?: Array<{ recordType?: string; data?: DataView }> } };
type OpcionesNfc = { signal?: AbortSignal };
type LectorNfc = { scan: (opciones?: OpcionesNfc) => Promise<void>; write: (message: { records: Array<{ recordType: string; data: string }> }, opciones?: OpcionesNfc) => Promise<void>; onreading: ((event: LectorEvento) => void) | null; onreadingerror: (() => void) | null };
type NavegadorNfc = Navigator & { NDEFReader?: new () => LectorNfc };

const CAMPO: Record<CampoCodigo, string> = { qr_codigo: 'QR', codigo_barras: 'código de barras', nfc_uid: 'NFC' };
const MAX_CANDIDATOS_VINCULAR = 50;
/** Propiedad de BienVista que corresponde a cada columna de código. */
const CLAVE_VISTA = { qr_codigo: 'qrCodigo', codigo_barras: 'codigoBarras', nfc_uid: 'nfcUid' } as const satisfies Record<CampoCodigo, keyof BienVista>;

type ReemplazoPendiente = { bien: BienVista; anterior: string; codigo: string; campo: CampoCodigo };

export function EscanerPage() {
  const { usuario, rolNombre, permisos } = useAuth();
  const { datos, cargando, enLinea, recargar } = useInventario(usuario?.id ?? null);
  const navigate = useNavigate();
  const puedeEditar = esAdministrador(rolNombre) || esSecretaria(rolNombre);
  const permisoBienes = String(permisos?.bienes ?? '').toLowerCase();
  const soloPropios = permisoBienes === 'view_own' && !puedeEditar;
  const [valor, setValor] = useState('');
  const [textoNdef, setTextoNdef] = useState('');
  const [campo, setCampo] = useState<CampoCodigo>('qr_codigo');
  const [estado, setEstado] = useState('');
  const [leyendoNfc, setLeyendoNfc] = useState(false);
  const [escribiendoNfc, setEscribiendoNfc] = useState(false);
  const [camaraActiva, setCamaraActiva] = useState(false);
  const [consulta, setConsulta] = useState(false);
  const [bienPerdida, setBienPerdida] = useState<BienVista | null>(null);
  const [busquedaVincular, setBusquedaVincular] = useState('');
  const [vinculando, setVinculando] = useState(false);
  const [reemplazo, setReemplazo] = useState<ReemplazoPendiente | null>(null);
  const scanner = useRef<Html5Qrcode | null>(null);
  // Un solo controlador para leer o escribir: Web NFC no permite ambas operaciones a la vez de forma útil.
  const controladorNfc = useRef<AbortController | null>(null);

  const bienesConsultables = useMemo(() => {
    const bienes = datos?.bienes ?? [];
    if (!soloPropios || !usuario) return bienes;
    const espaciosAsignados = new Set(datos?.espaciosResponsableIds ?? []);
    return bienes.filter((bien) =>
      bien.responsableId === usuario.id ||
      (bien.espacioId !== null && espaciosAsignados.has(bien.espacioId)),
    );
  }, [datos, soloPropios, usuario]);

  const coincidencias = useMemo(() => {
    const q = normalizarTexto(valor.trim());
    if (!q) return [];
    return bienesConsultables.filter((b) => [b.qrCodigo, b.codigoBarras, b.nfcUid, b.numInventario, b.numInventarioInterno]
      .some((codigo) => codigo && normalizarTexto(codigo) === q));
  }, [bienesConsultables, valor]);

  // Buscador de "Vincular código": cada palabra escrita debe aparecer en el número de
  // inventario, el número interno, la serie o la descripción (sin distinguir acentos ni mayúsculas).
  const candidatosVincular = useMemo(() => {
    const palabras = normalizarTexto(busquedaVincular).split(/\s+/).filter(Boolean);
    if (!palabras.length) return bienesConsultables;
    return bienesConsultables.filter((b) => {
      const texto = normalizarTexto([b.numInventario, b.numInventarioInterno, b.numSerie, b.descripcion].filter(Boolean).join(' '));
      return palabras.every((p) => texto.includes(p));
    });
  }, [bienesConsultables, busquedaVincular]);
  useEffect(() => () => { if (scanner.current?.isScanning) void scanner.current.stop().catch(() => undefined); }, []);
  // Al salir de la página se libera el lector NFC para que no siga escuchando etiquetas.
  useEffect(() => () => { controladorNfc.current?.abort(); controladorNfc.current = null; }, []);

  const iniciarCamara = async () => {
    setEstado('');
    setCamaraActiva(true);
    const lector = new Html5Qrcode('lector-codigo', { verbose: false, formatsToSupport: [
      Html5QrcodeSupportedFormats.QR_CODE, Html5QrcodeSupportedFormats.CODE_128,
      Html5QrcodeSupportedFormats.CODE_39, Html5QrcodeSupportedFormats.EAN_13,
      Html5QrcodeSupportedFormats.EAN_8, Html5QrcodeSupportedFormats.UPC_A,
      Html5QrcodeSupportedFormats.UPC_E, Html5QrcodeSupportedFormats.ITF,
      Html5QrcodeSupportedFormats.CODABAR, Html5QrcodeSupportedFormats.DATA_MATRIX,
    ] });
    scanner.current = lector;
    try {
      await lector.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 250, height: 180 } }, (texto, resultado) => {
        const formato = resultado.result.format?.formatName.toLowerCase() ?? '';
        const esQr = formato.includes('qr');
        setValor(texto.trim()); setBusquedaVincular(''); setCampo(esQr ? 'qr_codigo' : 'codigo_barras'); setConsulta(true); setEstado(esQr ? 'Código QR leído.' : 'Código de barras leído.');
        void lector.stop().catch(() => undefined); setCamaraActiva(false);
      }, () => undefined);
    } catch (e) { setEstado(e instanceof Error ? e.message : 'No se pudo iniciar la cámara.'); setCamaraActiva(false); }
  };

  /** Detiene cualquier lectura o escritura NFC en curso. */
  const detenerNfc = () => {
    controladorNfc.current?.abort(); controladorNfc.current = null;
    setLeyendoNfc(false); setEscribiendoNfc(false);
  };

  const cancelarNfc = () => {
    const accion = escribiendoNfc ? 'Escritura' : 'Lectura';
    detenerNfc(); setEstado(`${accion} NFC cancelada.`);
  };

  const leerNfc = async () => {
    const Reader = (navigator as NavegadorNfc).NDEFReader;
    if (!Reader) { setEstado('Este navegador no ofrece Web NFC. Prueba en Chrome para Android con HTTPS.'); return; }
    detenerNfc();
    const controlador = new AbortController(); controladorNfc.current = controlador;
    // Tras una lectura (o un error) se deja de escuchar, para no seguir reaccionando a etiquetas cercanas.
    const terminarLectura = () => {
      if (controladorNfc.current === controlador) { controlador.abort(); controladorNfc.current = null; }
      setLeyendoNfc(false);
    };
    try {
      const lector = new Reader();
      lector.onreading = (event) => {
        const ndef = event.message?.records?.map((r) => {
          if (!r.data) return '';
          const bytes = new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength);
          const offset = r.recordType === 'text' && bytes.length ? 1 + (bytes[0] & 0x3f) : 0;
          return new TextDecoder().decode(bytes.subarray(offset));
        }).find(Boolean) || '';
        const texto = event.serialNumber || ndef;
        setTextoNdef(ndef);
        if (texto) { setValor(texto.trim()); setBusquedaVincular(''); setCampo('nfc_uid'); setConsulta(true); setEstado(event.serialNumber ? 'UID NFC leído.' : 'Texto NDEF leído.'); }
        else setEstado('Etiqueta detectada sin UID ni texto NDEF legible.');
        terminarLectura();
      };
      lector.onreadingerror = () => { setEstado('No se pudo leer la etiqueta NFC.'); terminarLectura(); };
      setLeyendoNfc(true); await lector.scan({ signal: controlador.signal });
      if (!controlador.signal.aborted) setEstado('Acerca una etiqueta NFC al dispositivo.');
    } catch (e) {
      if (controlador.signal.aborted) return; // Cancelada por el usuario o al salir de la página
      terminarLectura(); setEstado(e instanceof Error ? e.message : 'No se pudo iniciar NFC.');
    }
  };

  const escribirNdef = async () => {
    const Reader = (navigator as NavegadorNfc).NDEFReader;
    if (!Reader || !valor.trim()) return;
    detenerNfc();
    const controlador = new AbortController(); controladorNfc.current = controlador;
    setEscribiendoNfc(true); setEstado('Acerca una etiqueta NFC para escribir el texto.');
    try { await new Reader().write({ records: [{ recordType: 'text', data: valor.trim() }] }, { signal: controlador.signal }); setEstado('Texto NDEF escrito correctamente.'); }
    catch (e) { if (!controlador.signal.aborted) setEstado(e instanceof Error ? e.message : 'No se pudo escribir NDEF.'); }
    finally { if (controladorNfc.current === controlador) { controladorNfc.current = null; setEscribiendoNfc(false); } }
  };

  const abrirPrestamo = (bien: BienVista) => {
    sessionStorage.setItem('prestamo:bien-preseleccionado', String(bien.id));
    navigate('/prestamos?iniciar=1');
  };

  /**
   * Vincula el código al bien. Antes valida que no pertenezca a otro bien y, si el bien ya
   * tiene un código distinto en ese campo, pide confirmación (confirmado = true al aceptar).
   */
  const vincular = async (bien: BienVista, confirmado = false) => {
    const codigo = valor.trim();
    if (!codigo || vinculando) return;
    const anterior = bien[CLAVE_VISTA[campo]]?.trim() ?? '';
    if (anterior && normalizarTexto(anterior) === normalizarTexto(codigo)) {
      setReemplazo(null);
      setEstado(`Este bien ya tiene vinculado ese ${CAMPO[campo]}.`);
      return;
    }
    setVinculando(true);
    setEstado('Verificando que el código no esté asignado a otro bien…');
    try {
      const { enUso, verificadoEnServidor } = await validarCodigoDisponible({ codigo, bien, bienes: datos?.bienes ?? [] });
      if (enUso) {
        setReemplazo(null);
        setEstado(`No se vinculó: el código "${codigo}" ya pertenece al bien ${enUso.numero} · ${enUso.descripcion} (como ${enUso.campoEtiqueta}).`);
        return;
      }
      if (anterior && !confirmado) {
        setReemplazo({ bien, anterior, codigo, campo });
        setEstado('');
        return;
      }
      setReemplazo(null);
      setEstado('Guardando código…');
      const modo = await vincularCodigoBien({ bien, campo, valor: codigo });
      const aviso = verificadoEnServidor ? '' : ' (duplicados revisados solo en la copia local)';
      setEstado((modo === 'offline' ? 'Código vinculado localmente; se sincronizará al volver la conexión.' : 'Código vinculado correctamente.') + aviso);
      await recargar();
    } catch (e) { setEstado(e instanceof Error ? e.message : 'No se pudo vincular el código.'); }
    finally { setVinculando(false); }
  };

  // La confirmación solo aplica mientras no cambien el código ni el tipo de campo.
  const reemplazoVigente = reemplazo && reemplazo.codigo === valor.trim() && reemplazo.campo === campo ? reemplazo : null;

  const alternarCamara = () => {
    if (camaraActiva) { void scanner.current?.stop().catch(() => undefined); setCamaraActiva(false); }
    else void iniciarCamara();
  };

  return <main className="mx-auto max-w-4xl space-y-5">
    <header><h1 className="text-2xl font-bold text-slate-900">Escáner de inventario</h1><p className="mt-1 text-sm text-slate-600">Lee QR, códigos de barras o etiquetas NFC. La búsqueda utiliza la copia local cuando no hay conexión.</p></header>
    {!enLinea && <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><WifiOff className="h-4 w-4"/> Consulta offline desde la caché de inventario.</div>}
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap gap-2">
        <button onClick={alternarCamara} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"><Camera className="h-4 w-4"/>{camaraActiva ? 'Detener cámara' : 'Leer con cámara'}</button>
        <button onClick={() => leyendoNfc ? cancelarNfc() : void leerNfc()} title={leyendoNfc ? 'Dejar de esperar una etiqueta NFC' : undefined} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800">{leyendoNfc ? <Loader2 className="h-4 w-4 animate-spin"/> : <Nfc className="h-4 w-4"/>}{leyendoNfc ? 'Leyendo NFC… Cancelar' : 'Leer NFC'}</button>
      </div>
      <div id="lector-codigo" className={camaraActiva ? 'max-w-md' : 'hidden'} />
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="block text-sm font-medium text-slate-800">Código leído o escrito
          <input value={valor} onChange={(e) => setValor(e.target.value)} placeholder="QR, barras, UID NFC o número de inventario" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"/>
        </label>
        <label className="block text-sm font-medium text-slate-800">Tipo a vincular
          <select value={campo} onChange={(e) => setCampo(e.target.value as CampoCodigo)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            {Object.entries(CAMPO).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setConsulta(true)} disabled={!valor.trim() || cargando} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium disabled:opacity-50"><Search className="h-4 w-4"/>Buscar en inventario</button>
        {textoNdef && textoNdef !== valor && <button onClick={() => { setValor(textoNdef); setCampo('nfc_uid'); setConsulta(true); }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium">Buscar texto NDEF</button>}
        {(navigator as NavegadorNfc).NDEFReader && <button onClick={() => escribiendoNfc ? cancelarNfc() : void escribirNdef()} disabled={!valor.trim() && !escribiendoNfc} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium disabled:opacity-50">{escribiendoNfc ? <Loader2 className="h-4 w-4 animate-spin"/> : <PenLine className="h-4 w-4"/>}{escribiendoNfc ? 'Escribiendo… Cancelar' : 'Escribir texto NDEF'}</button>}
      </div>
    </section>
    {estado && <p role="status" className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">{estado}</p>}
    {consulta && valor.trim() && <section className="space-y-3">
      <h2 className="font-semibold text-slate-900">{coincidencias.length ? `${coincidencias.length} coincidencia${coincidencias.length === 1 ? '' : 's'}` : 'No hay coincidencias'}</h2>
      {coincidencias.map((bien) => <article key={`${bien.localTempId ?? bien.id}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid gap-4 p-4 sm:grid-cols-[160px_1fr] sm:p-5">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            {bien.fotoPendientePreview || bien.imagenRuta
              ? <img src={bien.fotoPendientePreview || bien.imagenRuta || undefined} alt={`Fotografía de ${bien.descripcion}`} className="h-full w-full object-cover" />
              : <div className="flex flex-col items-center gap-1 text-slate-400"><ImageOff className="h-7 w-7"/><span className="text-xs">Sin fotografía</span></div>}
          </div>
          <div className="min-w-0 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-900 px-2 py-1 font-mono text-xs font-semibold text-white">{bien.numInventario ?? bien.numInventarioInterno}</span>
              <InsigniaEstadoBien estado={bien.estado}/><InsigniaEstadoFisico codigo={bien.estadoFisicoOficial}/>
              {bien.perdido && <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">Perdido</span>}
            </div>
            <div><h3 className="text-lg font-bold text-slate-900">{bien.descripcion}</h3><p className="text-sm text-slate-500">{bien.articuloNombre ?? 'Bien de inventario'}{bien.marcaNombre ? ` · ${bien.marcaNombre}` : ''}{bien.modeloNombre ? ` ${bien.modeloNombre}` : ''}</p></div>
            <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
              <div><dt className="inline font-medium text-slate-500">Ubicación: </dt><dd className="inline text-slate-800">{bien.edificioNombre ?? `Edificio #${bien.edificioId}`}{bien.espacioNombre ? ` · ${bien.espacioNombre}` : ' · Sin espacio'}</dd></div>
              <div><dt className="inline font-medium text-slate-500">Responsable: </dt><dd className="inline text-slate-800">{bien.responsableNombre || 'Sin responsable asignado'}</dd></div>
              {bien.numSerie && <div><dt className="inline font-medium text-slate-500">Serie: </dt><dd className="inline text-slate-800">{bien.numSerie}</dd></div>}
            </dl>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3 sm:px-5">
          <button onClick={() => abrirPrestamo(bien)} disabled={bien.dadoDeBaja || bien.perdido || Boolean(bien.prestamoActivo)} title={bien.prestamoActivo ? `Ya está en el préstamo ${bien.prestamoActivo.folio}` : undefined} className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50">Iniciar préstamo<ArrowRight className="h-4 w-4"/></button>
          {puedeEditar && !bien.perdido && !bien.dadoDeBaja && !bien.localTempId && <button onClick={() => setBienPerdida(bien)} title={!enLinea ? 'El reporte y las notificaciones se guardarán localmente.' : undefined} className="inline-flex items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800"><AlertTriangle className="h-4 w-4"/>Reportar pérdida</button>}
        </div>
      </article>)}
      {!coincidencias.length && <div className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-600">Se buscó en QR, código de barras, NFC, número de inventario y número interno{datos?.desdeCache ? ' (caché local)' : ''}.</div>}
      {!coincidencias.length && puedeEditar && bienesConsultables.length > 0 && <section className="rounded-xl border border-blue-200 bg-blue-50 p-4">
        <h3 className="font-semibold text-blue-950">Vincular este código a un bien existente</h3>
        <p className="mb-3 mt-1 text-sm text-blue-900">Se guardará como {CAMPO[campo]}{enLinea ? '.' : ' y se sincronizará al recuperar conexión.'}</p>
        {reemplazoVigente && <div role="alertdialog" aria-labelledby="reemplazo-titulo" className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p id="reemplazo-titulo" className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/><span>El bien <strong>{reemplazoVigente.bien.numInventario ?? reemplazoVigente.bien.numInventarioInterno} · {reemplazoVigente.bien.descripcion}</strong> ya tiene el {CAMPO[campo]} <strong className="font-mono">{reemplazoVigente.anterior}</strong>. ¿Reemplazarlo por <strong className="font-mono">{reemplazoVigente.codigo}</strong>?</span></p>
          <div className="mt-2 flex justify-end gap-2">
            <button onClick={() => setReemplazo(null)} disabled={vinculando} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm font-medium">Cancelar</button>
            <button onClick={() => void vincular(reemplazoVigente.bien, true)} disabled={vinculando} className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60">{vinculando && <Loader2 className="h-4 w-4 animate-spin"/>}Reemplazar</button>
          </div>
        </div>}
        <label className="mb-3 block text-sm font-medium text-blue-950">Buscar bien
          <span className="relative mt-1 block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/>
            <input type="search" value={busquedaVincular} onChange={(e) => setBusquedaVincular(e.target.value)} placeholder="Número de inventario, descripción o serie" className="w-full rounded-lg border border-blue-200 bg-white py-2 pl-9 pr-3 text-sm font-normal"/>
          </span>
        </label>
        <div className="max-h-64 space-y-2 overflow-auto">{candidatosVincular.slice(0, MAX_CANDIDATOS_VINCULAR).map((bien) => <button key={bien.localTempId ?? bien.id} onClick={() => void vincular(bien)} disabled={vinculando} className="flex w-full items-center justify-between gap-2 rounded-lg border border-blue-100 bg-white px-3 py-2 text-left text-sm hover:bg-blue-50 disabled:cursor-wait disabled:opacity-60"><span className="min-w-0"><span className="block">{bien.numInventario ?? bien.numInventarioInterno} · {bien.descripcion}</span>{bien.numSerie && <span className="block text-xs text-slate-500">Serie: {bien.numSerie}</span>}</span><Link2 className="h-4 w-4 shrink-0"/></button>)}</div>
        <p className="mt-2 text-xs text-blue-900">
          {!candidatosVincular.length ? 'Ningún bien coincide con la búsqueda.'
            : candidatosVincular.length > MAX_CANDIDATOS_VINCULAR ? `Mostrando ${MAX_CANDIDATOS_VINCULAR} de ${candidatosVincular.length} bienes; escribe más para acotar.`
            : `${candidatosVincular.length} ${candidatosVincular.length === 1 ? 'bien' : 'bienes'}.`}
        </p>
      </section>}
    </section>}
    {bienPerdida && datos && <ModalReportarPerdida
      bien={bienPerdida}
      usuarios={datos.catalogos.usuarios}
      actorId={usuario?.id ?? null}
      onCerrar={() => setBienPerdida(null)}
      onGuardado={async (advertencias) => {
        await recargar();
        setEstado(advertencias[0] ?? 'Bien marcado como perdido y notificación enviada.');
      }}
    />}
  </main>;
}
