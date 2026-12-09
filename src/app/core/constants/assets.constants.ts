/**
 * Constantes y utilidades para la gestión centralizada de recursos e imágenes del MFE Admin.
 */

export const DEFAULT_AVATAR_PATH = 'assets/images/default-avatar.svg';
export const PHOTO_CARD_PATH = DEFAULT_AVATAR_PATH;

export const ASSET_PATHS = {
  defaultAvatar: DEFAULT_AVATAR_PATH,
  photoCard: PHOTO_CARD_PATH,
  logoJcc: 'assets/images/logo-jcc.png'
};

/**
 * Devuelve la foto proporcionada o la foto por defecto si está vacía/nula.
 */
export function getFotoContadorOrDefault(fotoUrl?: string | null): string {
  if (!fotoUrl || typeof fotoUrl !== 'string') {
    return DEFAULT_AVATAR_PATH;
  }
  const trimmed = fotoUrl.trim();
  if (
    trimmed === '' ||
    trimmed === '...' ||
    (!trimmed.startsWith('data:') && !trimmed.startsWith('http') && !trimmed.startsWith('assets/'))
  ) {
    return DEFAULT_AVATAR_PATH;
  }
  if (trimmed.startsWith('data:')) {
    const commaIdx = trimmed.indexOf(',');
    const payload = commaIdx >= 0 ? trimmed.slice(commaIdx + 1).trim() : '';
    if (payload.length < 100) {
      const lower = payload.toLowerCase();
      if (!payload || lower.includes('no existe') || lower.includes('error')) {
        return DEFAULT_AVATAR_PATH;
      }
    }
    return trimmed;
  }
  const lower = trimmed.toLowerCase();
  if (lower.includes('placeholder') || lower.includes('no existe') || lower.includes('error')) {
    return DEFAULT_AVATAR_PATH;
  }
  return trimmed;
}
