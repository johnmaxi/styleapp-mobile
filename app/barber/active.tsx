// app/barber/active.tsx
import api from "@/api";
import { useAuth } from "@/context/AuthContext";
import { getRouteCoords, LatLng } from "@/utils/directions";
import { ClipperMarker, DestinationMarker } from "@/utils/mapMarkers";
import { getPalette } from "@/utils/palette";
import { normalizePhotoUri } from "@/utils/photo";
import database from "@react-native-firebase/database";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Image,
  Linking,
  Modal,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";

type ServiceRequest = {
  id: number;
  service_type?: string;
  address?: string;
  price?: number;
  status?: string;
  client_id?: number;
  assigned_barber_id?: number;
  payment_method?: string;
  latitude?: number;
  longitude?: number;
};

type ClientInfo = {
  id: number;
  name?: string;
  phone?: string;
  profile_photo?: string | null;
};
type GPSCoords = {
  latitude: number;
  longitude: number;
  heading?: number;
  updated_at?: number;
};

const PAYMENT_LABELS: Record<string, string> = {
  efectivo: "Efectivo",
  pse: "PSE",
  nequi: "Nequi",
  tarjeta: "Tarjeta",
};

// STATUS_INFO moved inside component to access t()

// ── Seguimiento GPS a nivel de módulo ──────────────────────────────────
// Vive fuera del componente para que el envío de ubicación no se corte
// cuando la pantalla se desmonta (por ejemplo al abrir el chat) mientras
// el servicio sigue activo, y para no abrir dos suscripciones a la vez.
const TRACKING_STATUSES = ["accepted", "on_route", "arrived"];
let trackingSub: Location.LocationSubscription | null = null;
let trackingServiceId: string | null = null;
let onTrackingCoords: ((coords: GPSCoords) => void) | null = null;
let firebaseErrorShown = false;

async function writeTrackingCoords(serviceId: string, coords: GPSCoords) {
  try {
    await database().ref(`tracking/service_${serviceId}`).set(coords);
    firebaseErrorShown = false;
  } catch (err: any) {
    console.log("Firebase tracking write error:", err?.code, err?.message);
    if (!firebaseErrorShown) {
      firebaseErrorShown = true; // un solo Alert, no uno cada 3 s
      Alert.alert(
        "Ubicación no compartida",
        `No se pudo enviar tu ubicación al cliente (${err?.code || "error"}).`,
      );
    }
  }
}

const REQUIRES_CASH_CONFIRM = ["efectivo", "nequi"];

export default function BarberActive() {
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useTranslation();
  const palette = getPalette(user?.gender);

  const STATUS_INFO: Record<string, { label: string; color: string }> = {
    accepted: { label: t("professional.active.goToClient"), color: palette.primary },
    on_route: { label: t("professional.active.onRoute"), color: "#2196F3" },
    arrived: { label: t("professional.active.arrived"), color: "#9C27B0" },
    completed: { label: t("client.status.completed"), color: "#4caf50" },
    cancelled: { label: t("client.status.cancelled"), color: "#dd0000" },
  };
  const params = useLocalSearchParams<{
    id: string;
    service_type?: string;
    address?: string;
    price?: string;
    status?: string;
    client_id?: string;
  }>();

  const [request, setRequest] = useState<ServiceRequest | null>(null);
  const [clientInfo, setClientInfo] = useState<ClientInfo | null>(null);
  const [clientPhotoFailed, setClientPhotoFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [myCoords, setMyCoords] = useState<GPSCoords | null>(null);
  const [clientCoords, setClientCoords] = useState<GPSCoords | null>(null);
  const [trackingActive, setTrackingActive] = useState(false);
  const [routeCoords, setRouteCoords] = useState<LatLng[]>([]);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [paymentModal, setPaymentModal] = useState(false);

  // ── Estado del modal de calificación al cliente ───────────────────────
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const [ratingLoading, setRatingLoading] = useState(false);
  // serviceId y clientId capturados al momento de completar
  const pendingRatingRef = useRef<{
    serviceId: number;
    clientId: number;
    clientName: string;
  } | null>(null);

  const mapRef = useRef<MapView>(null);
  const clientInfoRef = useRef<ClientInfo | null>(null);
  const requestRef = useRef<ServiceRequest | null>(null);
  const lastRouteCalc = useRef<number>(0);
  const lastRoutePos = useRef<LatLng | null>(null);
  const isMounted = useRef<boolean>(true);
  // Evita abrir dos suscripciones si startTracking se llama dos veces seguidas
  const startingRef = useRef<boolean>(false);
  // Último estado conocido del servicio, para decidir al desmontar
  const statusRef = useRef<string | undefined>(undefined);

  const updateRoute = useCallback(async (from: LatLng, to: LatLng) => {
    const now = Date.now();
    const lastPos = lastRoutePos.current;
    let movedEnough = true;
    if (lastPos) {
      const dlat = (from.latitude - lastPos.latitude) * 111000;
      const dlng =
        (from.longitude - lastPos.longitude) *
        111000 *
        Math.cos((from.latitude * Math.PI) / 180);
      movedEnough = Math.sqrt(dlat * dlat + dlng * dlng) > 50;
    }
    if (!lastPos || movedEnough || now - lastRouteCalc.current > 30000) {
      if (isMounted.current) setLoadingRoute(true);
      lastRouteCalc.current = now;
      lastRoutePos.current = from;
      try {
        const coords = await getRouteCoords(from, to);
        if (isMounted.current) setRouteCoords(coords);
      } finally {
        if (isMounted.current) setLoadingRoute(false);
      }
    }
  }, []);

  const loadRequest = useCallback(async () => {
    if (!params.id) return;
    try {
      for (const path of [
        `/service-requests/${params.id}`,
        `/service-request/${params.id}`,
      ]) {
        try {
          const res = await api.get(path);
          const data = res.data?.data || res.data?.request || res.data;
          if (data?.id) {
            if (isMounted.current) {
              setRequest(data);
              requestRef.current = data;
            }
            if (data.latitude && data.longitude && isMounted.current) {
              setClientCoords({
                latitude: data.latitude,
                longitude: data.longitude,
              });
            }
            if (data.client_id && !clientInfoRef.current) {
              try {
                const cr = await api.get(`/usuarios/me/${data.client_id}`);
                const cdata = cr.data?.user || cr.data;
                if (cdata?.name) {
                  const info = {
                    id: cdata.id,
                    name: cdata.name,
                    phone: cdata.phone,
                    profile_photo: normalizePhotoUri(cdata.profile_photo),
                  };
                  clientInfoRef.current = info;
                  if (isMounted.current) setClientInfo(info);
                }
              } catch {}
            }
            break;
          }
        } catch (e: any) {
          if (e?.response?.status !== 404) throw e;
        }
      }
    } catch {}
  }, [params.id]);

  useEffect(() => {
    if (params.id) {
      const initial: ServiceRequest = {
        id: Number(params.id),
        service_type: params.service_type,
        address: params.address,
        price: params.price ? Number(params.price) : undefined,
        status: params.status || "accepted",
        client_id: params.client_id ? Number(params.client_id) : undefined,
      };
      setRequest(initial);
      requestRef.current = initial;
    }
    loadRequest();
    const timer = setInterval(loadRequest, 8000);
    return () => clearInterval(timer);
  }, [loadRequest]);

  useEffect(() => {
    if (
      myCoords &&
      clientCoords &&
      request?.status !== "completed" &&
      request?.status !== "cancelled"
    ) {
      updateRoute(
        { latitude: myCoords.latitude, longitude: myCoords.longitude },
        { latitude: clientCoords.latitude, longitude: clientCoords.longitude },
      );
    }
    if (request?.status === "completed" || request?.status === "cancelled") {
      setRouteCoords([]);
    }
  }, [myCoords, clientCoords, request?.status]);

  const startTracking = useCallback(async () => {
    if (!params.id || startingRef.current) return;
    const serviceId = String(params.id);

    // Ya hay seguimiento de este servicio (p. ej. al volver del chat): reutilizarlo
    if (trackingSub && trackingServiceId === serviceId) {
      if (isMounted.current) setTrackingActive(true);
      return;
    }

    startingRef.current = true;
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        if (isMounted.current)
          Alert.alert("Permiso requerido", "Activa la ubicación en Ajustes.");
        return;
      }
      await Location.requestBackgroundPermissionsAsync().catch((err) =>
        console.log("Background location permission error:", err?.message),
      );

      // Si quedó seguimiento de otro servicio, cerrarlo antes de abrir uno nuevo
      if (trackingSub) {
        trackingSub.remove();
        trackingSub = null;
      }

      trackingSub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 3000,
          distanceInterval: 5,
        },
        (loc) => {
          const coords: GPSCoords = {
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
            heading: loc.coords.heading ?? 0,
            updated_at: Date.now(),
          };
          // La UI solo se actualiza si la pantalla está montada;
          // Firebase se escribe siempre mientras el servicio siga activo
          onTrackingCoords?.(coords);
          writeTrackingCoords(serviceId, coords);
        },
      );
      trackingServiceId = serviceId;
      if (isMounted.current) setTrackingActive(true);
    } catch (err: any) {
      console.log("startTracking error:", err?.message);
    } finally {
      startingRef.current = false;
    }
  }, [params.id]);

  const stopTracking = useCallback(async () => {
    const serviceId = trackingServiceId ?? (params.id ? String(params.id) : null);
    trackingSub?.remove();
    trackingSub = null;
    trackingServiceId = null;
    if (isMounted.current) {
      setTrackingActive(false);
      setRouteCoords([]);
    }
    if (serviceId) {
      try {
        await database().ref(`tracking/service_${serviceId}`).remove();
      } catch (err: any) {
        console.log("Firebase tracking remove error:", err?.code, err?.message);
      }
    }
  }, [params.id]);

  useEffect(() => {
    const s = request?.status;
    statusRef.current = s;
    if (s && TRACKING_STATUSES.includes(s)) startTracking();
    if (s === "completed" || s === "cancelled") stopTracking();
  }, [request?.status]);

  useEffect(() => {
    isMounted.current = true;
    // Mientras la pantalla está montada, las nuevas posiciones actualizan el mapa
    onTrackingCoords = (coords) => {
      if (!isMounted.current) return;
      setMyCoords(coords);
      try {
        mapRef.current?.animateToRegion(
          { ...coords, latitudeDelta: 0.008, longitudeDelta: 0.008 },
          300,
        );
      } catch {}
    };
    return () => {
      isMounted.current = false;
      onTrackingCoords = null;
      // No cortar el seguimiento si el servicio sigue activo
      // (el barbero abrió el chat o salió de la pantalla sin terminar),
      // ni si el estado aún no se conocía (la pantalla no alcanzó a cargar)
      const s = statusRef.current;
      if (s && !TRACKING_STATUSES.includes(s)) stopTracking();
    };
  }, []);

  const updateStatus = async (newStatus: string) => {
    if (!request?.id) return;
    setLoading(true);
    try {
      await api.patch(`/service-requests/${request.id}/status`, {
        status: newStatus,
      });
      if (isMounted.current) {
        setRequest((prev) => (prev ? { ...prev, status: newStatus } : prev));
      }
      if (newStatus === "on_route" && !trackingActive) startTracking();
    } catch (err: any) {
      Alert.alert(
        "Error",
        err?.response?.data?.error || "No se pudo actualizar el estado",
      );
    } finally {
      if (isMounted.current) setLoading(false);
    }
  };

  // ── Enviar calificación al cliente ────────────────────────────────────
  const handleSubmitRating = async () => {
    const pending = pendingRatingRef.current;
    if (!pending) return;
    setRatingLoading(true);
    try {
      await api.post("/ratings", {
        service_request_id: pending.serviceId,
        rated_id: pending.clientId,
        score: ratingStars,
        comment: ratingComment.trim() || null,
      });
      setRatingSubmitted(true);
      setTimeout(() => {
        if (isMounted.current) {
          setShowRatingModal(false);
          router.replace("/barber/home");
        }
      }, 1500);
    } catch (err: any) {
      Alert.alert(
        "Error",
        err?.response?.data?.error || "No se pudo enviar la calificación",
      );
    } finally {
      if (isMounted.current) setRatingLoading(false);
    }
  };

  const handleSkipRating = () => {
    Alert.alert(
      "¿Omitir calificación?",
      "La calificación ayuda a mantener la calidad del servicio. ¿Seguro que deseas omitirla?",
      [
        { text: "Calificar", style: "cancel" },
        {
          text: "Omitir",
          style: "destructive",
          onPress: () => {
            setShowRatingModal(false);
            setTimeout(() => router.replace("/barber/home"), 200);
          },
        },
      ],
    );
  };

  const handleFinalize = async (paymentConfirmed: boolean) => {
    if (!request?.id) return;
    // Capturar valores ANTES de operaciones async
    const serviceId = request.id;
    setLoading(true);
    setPaymentModal(false);
    try {
      const res = await api.post(`/payments/finalize-service/${serviceId}`, {
        payment_confirmed: paymentConfirmed,
      });
      if (res.data.ok) {
        await stopTracking();
        const { total, professional_amt, commission_amt, payment_method } =
          res.data.breakdown;
        // Obtener client_id del servidor (más confiable) o del ref
        const finalClientId =
          res.data.client_id || requestRef.current?.client_id || null;
        const finalClientName = clientInfoRef.current?.name || "el cliente";

        // Guardar datos para el modal de calificación
        if (finalClientId) {
          pendingRatingRef.current = {
            serviceId,
            clientId: finalClientId,
            clientName: finalClientName,
          };
        }

        Alert.alert(
          "✅ Servicio finalizado",
          `Pago: ${PAYMENT_LABELS[payment_method] || payment_method}\n` +
            `Total: $${Number(total).toLocaleString("es-CO")}\n` +
            `Tu pago (85%): $${Number(professional_amt).toLocaleString("es-CO")}\n` +
            `Comisión app (15%): $${Number(commission_amt).toLocaleString("es-CO")}`,
          [
            {
              text: "Continuar",
              onPress: () => {
                // Mostrar modal de calificación si hay cliente
                if (finalClientId && isMounted.current) {
                  setTimeout(() => setShowRatingModal(true), 400);
                } else {
                  setTimeout(() => router.replace("/barber/home"), 200);
                }
              },
            },
          ],
        );
      }
    } catch (err: any) {
      const data = err?.response?.data;
      if (data?.blocked) {
        Alert.alert(
          "⛔ Pago no confirmado",
          `${data.error}\n\nMonto: $${Number(data.required_amount || 0).toLocaleString("es-CO")} COP`,
          [{ text: "Entendido", style: "cancel" }],
        );
      } else {
        Alert.alert("Error", data?.error || "No se pudo finalizar el servicio");
      }
    } finally {
      if (isMounted.current) setLoading(false);
    }
  };

  const confirmCancel = () => {
    const penalty = Math.round((request?.price || 0) * 0.15);
    Alert.alert(
      "⚠️ Cancelar servicio",
      `Al cancelar un servicio aceptado se descontará el 15% ($${penalty.toLocaleString("es-CO")}) de tu saldo.\n\n¿Confirmas la cancelación?`,
      [
        { text: "No, continuar", style: "cancel" },
        {
          text: "Sí, cancelar",
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            try {
              await api.post(
                `/payments/cancel-service-professional/${request?.id}`,
              );
              await stopTracking();
              Alert.alert(
                "Servicio cancelado",
                "El servicio fue cancelado. Se notificó al cliente.",
                [
                  {
                    text: "OK",
                    onPress: () =>
                      setTimeout(() => router.replace("/barber/home"), 200),
                  },
                ],
              );
            } catch (err: any) {
              Alert.alert(
                "Error",
                err?.response?.data?.error || "No se pudo cancelar",
              );
            } finally {
              if (isMounted.current) setLoading(false);
            }
          },
        },
      ],
    );
  };

  const confirmArrived = () => {
    Alert.alert(
      "¿Llegaste al destino?",
      `Confirma que llegaste a:\n${request?.address || "la ubicación del cliente"}`,
      [
        { text: "No", style: "cancel" },
        { text: "Sí, llegué", onPress: () => updateStatus("arrived") },
      ],
    );
  };

  const confirmComplete = () => {
    const method = request?.payment_method || "";
    if (REQUIRES_CASH_CONFIRM.includes(method)) {
      setPaymentModal(true);
    } else {
      Alert.alert(
        t("professional.active.finish"),
        "¿Confirmas que el servicio fue completado?",
        [
          { text: "Cancelar", style: "cancel" },
          { text: "Sí, finalizar", onPress: () => handleFinalize(true) },
        ],
      );
    }
  };

  const price = request?.price ?? Number(params.price ?? 0);
  const method = request?.payment_method || "";
  const statusInfo =
    STATUS_INFO[request?.status || "accepted"] || STATUS_INFO.accepted;
  const mapRegion = myCoords
    ? { ...myCoords, latitudeDelta: 0.015, longitudeDelta: 0.015 }
    : clientCoords
      ? { ...clientCoords, latitudeDelta: 0.015, longitudeDelta: 0.015 }
      : null;

  const pendingClientName =
    pendingRatingRef.current?.clientName || "el cliente";

  return (
    <ScrollView
      contentContainerStyle={{
        backgroundColor: palette.background,
        paddingBottom: 40,
      }}
    >
      {/* ── MODAL CALIFICACIÓN AL CLIENTE ── */}
      <Modal visible={showRatingModal} transparent animationType="slide">
        <View
          style={{
            flex: 1,
            justifyContent: "flex-end",
            backgroundColor: "#00000099",
          }}
        >
          <View
            style={{
              backgroundColor: "#111",
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 28,
              gap: 16,
            }}
          >
            {ratingSubmitted ? (
              <View
                style={{ alignItems: "center", paddingVertical: 20, gap: 12 }}
              >
                <Text style={{ fontSize: 48 }}>⭐</Text>
                <Text
                  style={{
                    color: palette.primary,
                    fontWeight: "900",
                    fontSize: 20,
                    textAlign: "center",
                  }}
                >
                  ¡Calificación enviada!
                </Text>
                <Text style={{ color: "#aaa", textAlign: "center" }}>
                  Gracias por calificar a {pendingClientName}
                </Text>
              </View>
            ) : (
              <>
                <Text
                  style={{
                    color: "#fff",
                    fontWeight: "900",
                    fontSize: 20,
                    textAlign: "center",
                  }}
                >
                  ¿Cómo estuvo {pendingClientName}?
                </Text>
                <Text
                  style={{ color: "#aaa", textAlign: "center", fontSize: 14 }}
                >
                  Tu calificación ayuda a mantener la calidad de la comunidad
                </Text>

                {/* Estrellas */}
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "center",
                    gap: 8,
                  }}
                >
                  {[1, 2, 3, 4, 5].map((star) => (
                    <TouchableOpacity
                      key={star}
                      onPress={() => setRatingStars(star)}
                      style={{ padding: 4 }}
                    >
                      <Text style={{ fontSize: 36 }}>
                        {star <= ratingStars ? "⭐" : "☆"}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text
                  style={{
                    color: palette.primary,
                    textAlign: "center",
                    fontWeight: "700",
                  }}
                >
                  {ratingStars === 1
                    ? "Muy malo"
                    : ratingStars === 2
                      ? "Malo"
                      : ratingStars === 3
                        ? "Regular"
                        : ratingStars === 4
                          ? "Bueno"
                          : "Excelente"}
                </Text>

                {/* Comentario opcional */}
                <TextInput
                  value={ratingComment}
                  onChangeText={setRatingComment}
                  placeholder="Comentario opcional..."
                  placeholderTextColor="#555"
                  multiline
                  numberOfLines={3}
                  style={{
                    backgroundColor: "#1a1a1a",
                    borderRadius: 10,
                    padding: 12,
                    color: "#fff",
                    borderWidth: 1,
                    borderColor: "#333",
                    textAlignVertical: "top",
                    minHeight: 70,
                  }}
                />

                {/* Botón enviar */}
                <TouchableOpacity
                  onPress={handleSubmitRating}
                  disabled={ratingLoading}
                  style={{
                    backgroundColor: palette.primary,
                    padding: 16,
                    borderRadius: 12,
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{ color: palette.onPrimary, fontWeight: "900", fontSize: 16 }}
                  >
                    {ratingLoading
                      ? "Enviando..."
                      : `⭐ Calificar con ${ratingStars} estrella${ratingStars !== 1 ? "s" : ""}`}
                  </Text>
                </TouchableOpacity>

                {/* Omitir */}
                <TouchableOpacity
                  onPress={handleSkipRating}
                  style={{ alignItems: "center", paddingVertical: 8 }}
                >
                  <Text style={{ color: "#666", fontSize: 14 }}>
                    Omitir por ahora
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* ── MODAL PAGO ── */}
      <Modal visible={paymentModal} transparent animationType="slide">
        <View
          style={{
            flex: 1,
            justifyContent: "flex-end",
            backgroundColor: "#00000099",
          }}
        >
          <View
            style={{
              backgroundColor: "#1a1a1a",
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: 28,
              gap: 16,
            }}
          >
            <Text
              style={{
                color: "#fff",
                fontWeight: "900",
                fontSize: 20,
                textAlign: "center",
              }}
            >
              Confirmar pago recibido
            </Text>
            <View
              style={{
                backgroundColor: "#0d2137",
                borderRadius: 12,
                padding: 16,
                borderWidth: 1,
                borderColor: palette.primary,
              }}
            >
              <Text style={{ color: "#aaa", fontSize: 13 }}>
                Método de pago
              </Text>
              <Text
                style={{ color: palette.primary, fontWeight: "700", fontSize: 16 }}
              >
                {PAYMENT_LABELS[method] || method}
              </Text>
              <Text style={{ color: "#aaa", fontSize: 13, marginTop: 8 }}>
                Monto total
              </Text>
              <Text style={{ color: "#fff", fontWeight: "900", fontSize: 28 }}>
                ${price.toLocaleString("es-CO")} COP
              </Text>
              <Text style={{ color: "#888", fontSize: 12, marginTop: 8 }}>
                Al confirmar, se descontará el 15% ($
                {Math.round(price * 0.15).toLocaleString("es-CO")}) como
                comisión.
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => handleFinalize(true)}
              disabled={loading}
              style={{
                backgroundColor: "#0A7E07",
                padding: 16,
                borderRadius: 12,
                alignItems: "center",
              }}
            >
              <Text style={{ color: "#fff", fontWeight: "900", fontSize: 16 }}>
                ✅ Sí, recibí ${price.toLocaleString("es-CO")} por{" "}
                {PAYMENT_LABELS[method] || method}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setPaymentModal(false);
                Alert.alert(
                  "⛔ Servicio bloqueado",
                  `No puedes finalizar hasta confirmar que recibiste $${price.toLocaleString("es-CO")} COP.`,
                  [{ text: "Entendido" }],
                );
              }}
              style={{
                backgroundColor: "#2a0a0a",
                padding: 16,
                borderRadius: 12,
                alignItems: "center",
                borderWidth: 1,
                borderColor: "#B91C1C",
              }}
            >
              <Text
                style={{ color: "#EF4444", fontWeight: "700", fontSize: 15 }}
              >
                ❌ No he recibido el pago
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── MAPA ── */}
      {mapRegion && (
        <View style={{ height: 260, position: "relative" }}>
          <MapView
            ref={mapRef}
            provider={PROVIDER_GOOGLE}
            style={{ flex: 1 }}
            initialRegion={mapRegion}
          >
            {routeCoords.length > 1 && (
              <Polyline
                coordinates={routeCoords}
                strokeColor="#2196F3"
                strokeWidth={4}
                geodesic
              />
            )}
            {myCoords && (
              <Marker
                coordinate={myCoords}
                title="Tu ubicación"
                anchor={{ x: 0.5, y: 0.5 }}
                tracksViewChanges={true}
              >
                <ClipperMarker size={44} color="#2196F3" />
              </Marker>
            )}
            {clientCoords && (
              <Marker
                coordinate={clientCoords}
                title={t("professional.active.client")}
                description={request?.address}
                anchor={{ x: 0.5, y: 1.0 }}
                tracksViewChanges={true}
              >
                <DestinationMarker size={44} color={palette.primary} />
              </Marker>
            )}
          </MapView>
          <View
            style={{
              position: "absolute",
              top: 10,
              left: 10,
              backgroundColor: "#000000bb",
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderWidth: 1,
              borderColor: statusInfo.color,
            }}
          >
            <Text
              style={{
                color: statusInfo.color,
                fontSize: 12,
                fontWeight: "700",
              }}
            >
              {statusInfo.label}
            </Text>
          </View>
          {loadingRoute && (
            <View
              style={{
                position: "absolute",
                top: 10,
                right: 10,
                backgroundColor: "#000000bb",
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 6,
              }}
            >
              <Text style={{ color: "#2196F3", fontSize: 11 }}>
                Calculando ruta...
              </Text>
            </View>
          )}
        </View>
      )}

      {/* ── DETALLES ── */}
      <View style={{ padding: 20, gap: 12 }}>
        <View
          style={{
            backgroundColor: palette.card,
            padding: 14,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: statusInfo.color,
            gap: 4,
          }}
        >
          <Text
            style={{ color: statusInfo.color, fontWeight: "900", fontSize: 16 }}
          >
            {statusInfo.label}
          </Text>
          <Text style={{ color: palette.text }}>
            {request?.service_type ||
              params.service_type ||
              t("professional.active.service")}
          </Text>
          <Text style={{ color: "#aaa", fontSize: 13 }}>
            📍 {request?.address || params.address || "Sin dirección"}
          </Text>
          <Text
            style={{ color: palette.primary, fontWeight: "700", fontSize: 18 }}
          >
            ${price.toLocaleString("es-CO")} COP
          </Text>
          {method && (
            <Text style={{ color: "#888", fontSize: 13 }}>
              💳 {PAYMENT_LABELS[method] || method}
            </Text>
          )}
        </View>

        {clientInfo?.name && (
          <View
            style={{
              backgroundColor: palette.card,
              padding: 12,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: "#333",
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              {clientInfo.profile_photo && !clientPhotoFailed ? (
                <Image
                  source={{ uri: clientInfo.profile_photo }}
                  onError={() => setClientPhotoFailed(true)}
                  style={{ width: 48, height: 48, borderRadius: 24 }}
                />
              ) : (
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 24,
                    backgroundColor: "#555",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{ color: "#fff", fontWeight: "700", fontSize: 20 }}
                  >
                    {clientInfo.name.trim().charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={{ color: "#888", fontSize: 12 }}>Cliente</Text>
                <Text style={{ color: palette.text, fontWeight: "700" }}>
                  {clientInfo.name}
                </Text>
              </View>
            </View>
          </View>
        )}

        <View style={{ flexDirection: "row", gap: 10 }}>
          <TouchableOpacity
            onPress={() =>
              router.push({
                pathname: "/chat/[serviceRequestId]",
                params: {
                  serviceRequestId: String(request?.id),
                  otherUserName:
                    clientInfo?.name || t("professional.active.client"),
                },
              })
            }
            style={{
              flex: 1,
              backgroundColor: "#0d1b2e",
              padding: 14,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: "#4a90e2",
              alignItems: "center",
            }}
          >
            <Text style={{ color: "#4a90e2", fontWeight: "700" }}>💬 Chat</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              if (clientInfo?.phone) Linking.openURL("tel:" + clientInfo.phone);
              else
                Alert.alert(
                  "Sin teléfono",
                  "El cliente no tiene teléfono registrado",
                );
            }}
            style={{
              flex: 1,
              backgroundColor: "#0a2a0a",
              padding: 14,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: "#4caf50",
              alignItems: "center",
            }}
          >
            <Text style={{ color: "#4caf50", fontWeight: "700" }}>
              📞 Llamar
            </Text>
          </TouchableOpacity>
        </View>

        {!trackingActive &&
          ["accepted", "on_route", "arrived"].includes(
            request?.status || "",
          ) && (
            <TouchableOpacity
              onPress={startTracking}
              style={{
                backgroundColor: "#1a1a1a",
                padding: 12,
                borderRadius: 10,
                alignItems: "center",
                borderWidth: 1,
                borderColor: "#888",
              }}
            >
              <Text style={{ color: "#aaa", fontWeight: "700" }}>
                📍 Activar GPS
              </Text>
            </TouchableOpacity>
          )}

        {request?.status === "accepted" && (
          <TouchableOpacity
            onPress={() => updateStatus("on_route")}
            disabled={loading}
            style={{
              backgroundColor: "#1f4eb5",
              padding: 14,
              borderRadius: 10,
              alignItems: "center",
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
              {loading ? "Actualizando..." : "🚗 Estoy en camino"}
            </Text>
          </TouchableOpacity>
        )}

        {request?.status === "on_route" && (
          <TouchableOpacity
            onPress={confirmArrived}
            disabled={loading}
            style={{
              backgroundColor: "#6a1fb5",
              padding: 14,
              borderRadius: 10,
              alignItems: "center",
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
              {loading ? "Actualizando..." : "📍 Llegué al destino"}
            </Text>
          </TouchableOpacity>
        )}

        {(request?.status === "arrived" || request?.status === "on_route") && (
          <TouchableOpacity
            onPress={confirmComplete}
            disabled={loading}
            style={{
              backgroundColor:
                request?.status === "arrived" ? "#0A7E07" : "transparent",
              padding: 14,
              borderRadius: 10,
              alignItems: "center",
              borderWidth: request?.status === "on_route" ? 1 : 0,
              borderColor: "#4caf50",
            }}
          >
            <Text
              style={{
                color: "#fff",
                fontWeight: request?.status === "arrived" ? "900" : "700",
                fontSize: 16,
              }}
            >
              {loading ? "Finalizando..." : "✅ Finalizar servicio"}
            </Text>
          </TouchableOpacity>
        )}

        {["accepted", "on_route", "arrived"].includes(
          request?.status || "",
        ) && (
          <TouchableOpacity
            onPress={confirmCancel}
            disabled={loading}
            style={{
              borderWidth: 1,
              borderColor: "#dd0000",
              padding: 12,
              borderRadius: 10,
              alignItems: "center",
            }}
          >
            <Text style={{ color: "#dd0000", fontWeight: "700" }}>
              ❌ Cancelar servicio
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={() => router.replace("/barber/home")}
          style={{
            borderWidth: 1,
            borderColor: "#555",
            padding: 12,
            borderRadius: 10,
            alignItems: "center",
          }}
        >
          <Text style={{ color: "#aaa" }}>Volver al inicio</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}
