// utils/directions.ts
// Obtiene la ruta por calles reales entre dos puntos a través del backend
// (proxy de Google Directions API). Si falla, devuelve una línea recta como fallback

import api from "@/api";

export type LatLng = { latitude: number; longitude: number };

// Obtener ruta completa por calles reales
// Devuelve array de puntos para dibujar en Polyline
export async function getRouteCoords(
  origin: LatLng,
  destination: LatLng
): Promise<LatLng[]> {
  try {
    const res = await api.get("/maps/route", {
      params: {
        originLat: origin.latitude,
        originLng: origin.longitude,
        destLat: destination.latitude,
        destLng: destination.longitude,
      },
    });

    const coords: LatLng[] = Array.isArray(res.data?.data) ? res.data.data : [];
    if (coords.length > 1) return coords;

    console.log("Directions: respuesta sin ruta", res.data);
    // Fallback: línea recta
    return [origin, destination];
  } catch (e: any) {
    console.log("Directions error:", e?.response?.status, e?.message);
    // Fallback: línea recta
    return [origin, destination];
  }
}
