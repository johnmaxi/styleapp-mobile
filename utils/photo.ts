// utils/photo.ts
// Normaliza una foto de perfil para usarla como uri en <Image>:
// - URLs (http/https) y data URIs se usan tal cual
// - base64 crudo (sin prefijo) recibe el prefijo data:image/jpeg;base64,
// - vacío o ausente devuelve null
export function normalizePhotoUri(raw?: string | null): string | null {
  if (!raw) return null;
  if (raw.startsWith("http") || raw.startsWith("data:")) return raw;
  return `data:image/jpeg;base64,${raw}`;
}
