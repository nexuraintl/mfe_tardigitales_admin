import { TipoSolicitud } from '../../enums/tipos.enum';
import { EstadoTarjeta } from '../../enums/estados.enum';

export const MAPA_TIPOS_SOLICITUD: Record<string, string> = {
  primeraVez: TipoSolicitud.PRIMERA_VEZ,
  primera_vez: TipoSolicitud.PRIMERA_VEZ,
  duplicado: TipoSolicitud.DUPLICADO,
  sustitucion: TipoSolicitud.SUSTITUCION,
  modificacion: TipoSolicitud.MODIFICACION,
  renovacion: TipoSolicitud.RENOVACION
};

/**
 * Formatea de forma segura y centralizada el tipo de solicitud/asociado o sociedad.
 */
export function formatTipoSolicitud(val?: string | null): string {
  if (!val) return TipoSolicitud.PRIMERA_VEZ;
  const cleanKey = String(val).trim();
  if (MAPA_TIPOS_SOLICITUD[cleanKey]) {
    return MAPA_TIPOS_SOLICITUD[cleanKey];
  }
  const lower = cleanKey.toLowerCase();
  if (lower === 'sustitucion') return TipoSolicitud.SUSTITUCION;
  if (lower === 'modificacion') return TipoSolicitud.MODIFICACION;
  if (lower === 'renovacion') return TipoSolicitud.RENOVACION;
  if (lower === 'primera_vez' || lower === 'primeravez') return TipoSolicitud.PRIMERA_VEZ;
  if (lower === 'duplicado') return TipoSolicitud.DUPLICADO;

  return cleanKey.charAt(0).toUpperCase() + cleanKey.slice(1);
}

/**
 * Devuelve la clase CSS de badge correspondiente según el Estado de la Tarjeta.
 */
export function getEstadoTarjetaBadgeClass(estado?: string | null): string {
  if (!estado) return 'bg-warning-subtle text-warning border border-warning-subtle';
  const val = String(estado).trim().toLowerCase();
  if (val === 'activa' || val === 'vigente') {
    return 'bg-success-subtle text-success border border-success-subtle';
  }
  if (val === 'emitida' || val === 'pendiente') {
    return 'bg-warning-subtle text-warning border border-warning-subtle';
  }
  if (val === 'cancelada') {
    return 'bg-danger-subtle text-danger border border-danger-subtle';
  }
  if (val === 'suspendida') {
    return 'bg-secondary-subtle text-secondary border border-secondary-subtle';
  }
  return 'bg-warning-subtle text-warning border border-warning-subtle';
}

/**
 * Lista canónica de acrónimos y siglas oficiales del sistema JCC / Platform.
 * Siempre deben mostrarse en mayúscula sostenida en toda la solución.
 */
export const CANONICAL_ACRONYMS: readonly string[] = [
  'MYJCC',
  'NIT',
  'JCC',
  'IES',
  'QR',
  'PDF',
  'CC',
  'CE',
  'PPT',
  'TI',
  'ID',
  'CSV',
  'API',
  'URL',
  'SHA256'
];

const ACRONYM_REGEX = new RegExp(`\\b(${CANONICAL_ACRONYMS.join('|')})\\b`, 'gi');

/**
 * Normaliza cualquier texto, título, etiqueta o encabezado de columna:
 * - Asegura que siglas y acrónimos oficiales (como NIT, JCC, QR, PDF, etc.)
 *   aparezcan siempre en mayúscula sostenida de forma canónica.
 * - Respeta acentos y términos compuestos.
 */
export function formatCanonicalLabel(text?: string | null): string {
  if (!text) return '';
  const trimmed = String(text).trim();
  if (!trimmed) return '';

  return trimmed.replace(ACRONYM_REGEX, (match) => match.toUpperCase());
}

/**
 * Normaliza el código de tipo de documento de contadores (CC, CE, PPT, etc.).
 */
export function normalizeTipoDocumentoCode(val?: string | null): string {
  const raw = String(val ?? '').trim().toUpperCase();
  if (!raw) return 'CC';
  if (raw === 'CE' || raw === 'C.E.' || raw.includes('EXTRANJER')) {
    return 'CE';
  }
  if (raw === 'PPT' || raw.includes('PPT')) {
    return 'PPT';
  }
  if (raw === 'CC' || raw === 'C.C.' || raw.includes('CIUDADAN') || raw === 'CEDULA' || raw === 'CÉDULA') {
    return 'CC';
  }
  return raw;
}

/**
 * Retorna la etiqueta legible para el tipo de documento en credencial visual, PDF y vistas de detalle.
 * - CC -> Cédula de ciudadanía
 * - CE -> Cédula de extranjería
 * - PPT -> PPT
 */
export function formatTipoDocumentoLabel(val?: string | null): string {
  const code = normalizeTipoDocumentoCode(val);
  if (code === 'CE') return 'Cédula de extranjería';
  if (code === 'PPT') return 'PPT';
  if (code === 'CC') return 'Cédula de ciudadanía';
  return code;
}

