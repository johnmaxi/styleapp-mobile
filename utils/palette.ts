// utils/palette.ts

export type Palette = {
  background: string;
  card: string;
  primary: string;
  text: string;
  accent: string;
  danger: string;
  primarySoft: string;
  border: string;
  onPrimary: string;
};

// Acepta "female", "f" y "femenino" sin distinguir mayúsculas ni espacios.
export const isFemale = (gender?: string | null): boolean => {
  const g = (gender ?? "").trim().toLowerCase();
  return g === "female" || g === "f" || g === "femenino";
};

// Agrega el canal alfa a un color hex: withAlpha("#D4AF37", "20") → "#D4AF3720".
// Acepta "#RGB" y "#RRGGBB"; si el color ya trae alfa, lo reemplaza.
export const withAlpha = (hex: string, alpha: string): string => {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return `#${h.slice(0, 6)}${alpha}`;
};

const FEMALE_PALETTE: Palette = {
  background: "#0d0d0d",
  card: "#1a1a1a",
  primary: "#D8A7B1",
  text: "#ffffff",
  accent: "#D8A7B1",
  danger: "#dd0000",
  primarySoft: "#F3DDE1",
  border: "#C58C99",
  onPrimary: "#3B2A2F",
};

// Masculino: dorado con negro
const MALE_PALETTE: Palette = {
  background: "#000000",
  card: "#111111",
  primary: "#D4AF37",
  text: "#ffffff",
  accent: "#D4AF37",
  danger: "#dd0000",
  primarySoft: "#F5E6B3",
  border: "#8A6F1F",
  onPrimary: "#000000",
};

export const getPalette = (gender?: string | null): Palette =>
  isFemale(gender) ? FEMALE_PALETTE : MALE_PALETTE;
