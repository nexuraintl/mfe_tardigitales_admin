/**
 * Configuración centralizada del Microservicio, Core Auth y Entidad Cliente.
 * - CLIENT_ID: Cargado dinámicamente en runtime desde `runtime-config.json`
 *   (inyectado por el contenedor desde `DB_GESTION_CLIENT_ID` / `CLIENT_ID`, sin valores quemados).
 * - Negocio y Core Auth comparten el mismo CLIENT_ID unificado.
 */
export const API_BASE: string = '/apig/tardigitales/admin';
export let CLIENT_ID: number = 0;
export const TOKEN_URL: string = '/api/Usuarios/getTokenForGatewayUrl';

export const AUTH_MODULE: string = 'TarjetasDigitales';
export const AUTH_SESSION_URL: string = '/apig/core/auth/session';
export const AUTH_PERMISSIONS_URL: string = '/apig/core/auth/permissions';
export const AUTH_LOGIN_REDIRECT_URL: string = '/admin';

export function getClientId(): number {
  return CLIENT_ID;
}

export async function loadRuntimeConfig(): Promise<void> {
  try {
    const res = await fetch('runtime-config.json', { cache: 'no-store' });
    if (res.ok) {
      const cfg = await res.json();
      const parsed = Number(cfg?.clientId ?? cfg?.client_id ?? cfg?.DB_GESTION_CLIENT_ID ?? cfg?.CLIENT_ID);
      if (Number.isInteger(parsed) && parsed > 0) {
        CLIENT_ID = parsed;
      }
    }
  } catch (err) {
    console.warn('[RuntimeConfig] No se pudo cargar runtime-config.json:', err);
  }
}
