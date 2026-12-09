// constants/cities.ts
// Ciudades disponibles en la app (registro y dirección del servicio)

export const CITIES = [
  "Medellin",
  "Bogota",
  "Cali",
  "Barranquilla",
  "Bucaramanga",
  "Pereira",
  "Manizales",
];

export const DEFAULT_CITY = "Medellin";

// Minúsculas y sin tildes, para comparar "Medellín" con "Medellin"
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

// Devuelve la ciudad de la lista que coincide con `city` (ignorando tildes y
// mayúsculas), la ciudad tal cual si no está en la lista, o DEFAULT_CITY si viene vacía
export function resolveCity(city?: string | null): string {
  if (!city || !city.trim()) return DEFAULT_CITY;
  const match = CITIES.find((c) => normalizeText(c) === normalizeText(city));
  return match ?? city.trim();
}

// Arma el texto para geocodificar: "<dirección>, <ciudad>, Colombia".
// No duplica la ciudad ni el país si el usuario ya los escribió.
export function buildGeocodeQuery(address: string, city: string): string {
  const clean = address.trim().replace(/[,\s]+$/, "");
  const normalized = normalizeText(clean);
  const parts = [clean];
  if (city && !normalized.includes(normalizeText(city))) parts.push(city);
  if (!normalized.includes("colombia")) parts.push("Colombia");
  return parts.join(", ");
}
