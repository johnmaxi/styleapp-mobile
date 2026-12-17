// app/profile.tsx  — versión actualizada con "Cambiar contraseña"
import AsyncStorage from "@react-native-async-storage/async-storage";
import database from "@react-native-firebase/database";
import { useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import api from "../api";
import { useAuth } from "../context/AuthContext";
import { getPalette } from "../utils/palette";
import { normalizePhotoUri } from "../utils/photo";

type Request = { status?: string; price?: number };

type Summary = {
  total: number;
  completed: number;
  open: number;
  accepted: number;
  spent: number;
};

const PROFESSIONAL_ROLES = ["barber", "estilista"];

const DELETE_ACCOUNT_TEXT =
  "Se eliminarán tu nombre, correo, teléfono, dirección, fotos, documentos, " +
  "mensajes de chat y ubicación. Por obligaciones legales, los registros " +
  "contables y de pagos se conservan sin datos que te identifiquen. " +
  "Esta acción no se puede deshacer.";

// Borra en Firebase el chat y el seguimiento de cada servicio. Mejor esfuerzo:
// nunca lanza y no espera más de 5 s (sin conexión, remove() no resuelve).
async function cleanupFirebaseNodes(serviceIds: number[]) {
  try {
    const removals = serviceIds.flatMap((id) => [
      database().ref(`chats/service_${id}`).remove(),
      database().ref(`tracking/service_${id}`).remove(),
    ]);
    await Promise.race([
      Promise.allSettled(removals),
      new Promise((resolve) => setTimeout(resolve, 5000)),
    ]);
  } catch {}
}

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<Request[]>([]);
  const [profileData, setProfileData] = useState<any>(null);
  const [proStats, setProStats] = useState<Summary | null>(null);

  // Eliminación de cuenta
  const [showDelete, setShowDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);

  const palette = getPalette(user?.gender);
  const isProfessional = PROFESSIONAL_ROLES.includes(user?.role ?? "");

  const openDeleteModal = () => {
    setDeletePassword("");
    setDeleteError(null);
    setShowDelete(true);
  };

  const closeDeleteModal = () => {
    if (deletingRef.current) return;
    setShowDelete(false);
    setDeletePassword("");
    setDeleteError(null);
  };

  const handleDeleteAccount = async () => {
    // Evita doble toque: el ref se actualiza al instante, el estado no
    if (deletingRef.current || !deletePassword) return;
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError(null);

    let serviceIds: number[] = [];
    let aviso: string | null = null;
    try {
      const res = await api.delete("/usuarios/me", {
        data: { password: deletePassword },
      });
      if (!res.data?.ok) throw new Error("respuesta inesperada");
      serviceIds = Array.isArray(res.data?.serviceIds)
        ? res.data.serviceIds.filter((id: unknown) => Number.isInteger(id))
        : [];
      aviso = typeof res.data?.aviso === "string" ? res.data.aviso : null;
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 403) {
        setDeleteError("Contraseña incorrecta");
      } else if (status === 409) {
        setDeleteError(
          err?.response?.data?.error ||
            "Tienes un servicio en curso. Finalízalo o cancélalo antes de eliminar tu cuenta.",
        );
      } else {
        setDeleteError("No se pudo eliminar la cuenta. Intenta de nuevo.");
      }
      deletingRef.current = false;
      setDeleting(false);
      return;
    }

    // La cuenta ya no existe en el backend: de aquí en adelante nada debe frenar el cierre
    setDeletePassword("");
    await cleanupFirebaseNodes(serviceIds);

    // Sesión local: token y usuario (incluye la foto) los borra logout();
    // además los datos de perfil guardados en el registro y el token viejo de AsyncStorage
    await Promise.allSettled([
      SecureStore.deleteItemAsync("styleapp_profile_defaults"),
      AsyncStorage.removeItem("token"),
    ]);
    try {
      await logout();
    } catch {}

    setShowDelete(false);
    deletingRef.current = false;
    setDeleting(false);
    // Igual que el cierre de sesión de client/home y barber/home.
    // Sin historial (layouts con <Slot />): replace deja login como única pantalla
    router.replace("/login");
    Alert.alert("Tu cuenta fue eliminada", aviso ?? undefined);
  };

  useEffect(() => {
    (async () => {
      try {
        const profileRes = await api.get(`/usuarios/me/${user?.id}`);
        setProfileData(profileRes?.data?.user ?? profileRes?.data);

        if (isProfessional) {
          const statsRes = await api.get("/auth/professional-stats");
          const s = statsRes?.data?.data ?? statsRes?.data ?? {};
          setProStats({
            total: Number(s.total ?? s.total_services ?? 0),
            completed: Number(s.completed ?? s.completed_services ?? 0),
            open: Number(s.open ?? s.open_services ?? 0),
            accepted: Number(s.accepted ?? s.in_progress ?? 0),
            spent: Number(s.total_earned ?? 0),
          });
          return;
        }

        const res = await api.get("/service-requests/mine");
        const data = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.data)
            ? res.data.data
            : [];
        setRequests(data);
      } catch {
        setRequests([]);
      } finally {
        setLoading(false);
      }
    })();
  }, [user?.id, isProfessional]);

  const summary = useMemo<Summary>(() => {
    if (isProfessional && proStats) return proStats;
    const completed = requests.filter((r) => r.status === "completed").length;
    const open = requests.filter((r) => r.status === "open").length;
    const accepted = requests.filter(
      (r) => r.status === "accepted" || r.status === "on_route",
    ).length;
    const spent = requests
      .filter((r) => r.status === "completed")
      .reduce((sum, r) => sum + Number(r.price || 0), 0);
    return { total: requests.length, completed, open, accepted, spent };
  }, [requests, isProfessional, proStats]);

  const renderStars = (rating: number) => {
    return [1, 2, 3, 4, 5].map((star) => (
      <Text
        key={star}
        style={{
          fontSize: 20,
          color: star <= rating ? palette.primary : "#444",
        }}
      >
        ★
      </Text>
    ));
  };

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: palette.background,
        }}
      >
        <ActivityIndicator color={palette.primary} />
      </View>
    );
  }

  const rating = Number(profileData?.rating ?? 0);
  const profilePhoto = normalizePhotoUri(profileData?.profile_photo);

  return (
    <ScrollView
      contentContainerStyle={{
        padding: 24,
        backgroundColor: palette.background,
        gap: 10,
      }}
    >
      <Text
        style={{
          fontSize: 24,
          fontWeight: "700",
          color: palette.text,
          marginBottom: 8,
        }}
      >
        Mi perfil
      </Text>

      {/* FOTO DE PERFIL */}
      <View style={{ alignItems: "center", marginBottom: 12 }}>
        {profilePhoto ? (
          <Image
            source={{ uri: profilePhoto }}
            style={{
              width: 100,
              height: 100,
              borderRadius: 50,
              borderWidth: 2,
              borderColor: palette.primary,
            }}
          />
        ) : (
          <View
            style={{
              width: 100,
              height: 100,
              borderRadius: 50,
              backgroundColor: palette.card,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 2,
              borderColor: palette.primary,
            }}
          >
            <Text style={{ fontSize: 40 }}>👤</Text>
          </View>
        )}
        <Text
          style={{
            color: palette.text,
            fontWeight: "700",
            fontSize: 18,
            marginTop: 8,
          }}
        >
          {profileData?.name || user?.email}
        </Text>
        {["barber", "estilista"].includes(user?.role ?? "") && (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              marginTop: 4,
            }}
          >
            <Text style={{ color: "#aaa", fontSize: 12 }}>
              {profileData?.registration_status === "approved"
                ? "✅ Profesional verificado"
                : "⏳ Verificación pendiente"}
            </Text>
          </View>
        )}
      </View>

      {/* CALIFICACIONES */}
      {(["barber", "estilista"].includes(user?.role ?? "") || rating > 0) && (
        <View
          style={{
            backgroundColor: palette.card,
            padding: 14,
            borderRadius: 10,
            alignItems: "center",
          }}
        >
          <Text
            style={{ color: palette.text, fontWeight: "700", marginBottom: 6 }}
          >
            Calificación
          </Text>
          <View style={{ flexDirection: "row" }}>
            {renderStars(Math.round(rating))}
          </View>
          <Text style={{ color: "#aaa", fontSize: 12, marginTop: 4 }}>
            {rating > 0 ? `${rating.toFixed(1)} / 5` : "Sin calificaciones aún"}
          </Text>
        </View>
      )}

      {/* RESUMEN */}
      <Text style={{ marginTop: 10, color: palette.text, fontWeight: "700" }}>
        Resumen de actividad
      </Text>
      <View
        style={{
          backgroundColor: palette.card,
          padding: 14,
          borderRadius: 10,
          gap: 6,
        }}
      >
        <Text style={{ color: palette.text }}>
          Total solicitudes: {summary.total}
        </Text>
        <Text style={{ color: palette.text }}>Abiertas: {summary.open}</Text>
        <Text style={{ color: palette.text }}>
          En curso: {summary.accepted}
        </Text>
        <Text style={{ color: palette.text }}>
          Completadas: {summary.completed}
        </Text>
        <Text style={{ color: palette.primary, fontWeight: "700" }}>
          {user?.role === "client" ? "Total gastado" : "Total ganado"}: $
          {summary.spent.toLocaleString("es-CO")}
        </Text>
      </View>

      {/* RECARGAR SALDO (no aplica a clientes) */}
      {user?.role !== "client" && (
        <TouchableOpacity
          style={{
            borderWidth: 1,
            borderColor: palette.primary,
            padding: 14,
            borderRadius: 10,
            alignItems: "center",
            marginTop: 4,
          }}
          onPress={() => alert("Función de recarga disponible próximamente")}
        >
          <Text style={{ color: palette.primary, fontWeight: "700" }}>
            💳 Recargar saldo
          </Text>
        </TouchableOpacity>
      )}

      {/* EDITAR PERFIL */}
      <TouchableOpacity
        style={{
          borderWidth: 1,
          borderColor: palette.primary,
          padding: 14,
          borderRadius: 10,
          alignItems: "center",
        }}
        onPress={() => router.push("/edit-profile")}
      >
        <Text style={{ color: palette.primary, fontWeight: "700" }}>
          ✏️ Editar perfil
        </Text>
      </TouchableOpacity>

      {/* CAMBIAR CONTRASEÑA ← NUEVO */}
      <TouchableOpacity
        style={{
          borderWidth: 1,
          borderColor: "#555",
          padding: 14,
          borderRadius: 10,
          alignItems: "center",
        }}
        onPress={() => router.push("/change-password")}
      >
        <Text style={{ color: palette.text, fontWeight: "700" }}>
          🔑 Cambiar contraseña
        </Text>
      </TouchableOpacity>

      {user?.role === "client" && (
        <TouchableOpacity
          onPress={() => router.push("/client/create-service")}
          style={{
            borderWidth: 1,
            borderColor: palette.primary,
            padding: 12,
            borderRadius: 10,
            alignItems: "center",
          }}
        >
          <Text style={{ color: palette.text, textAlign: "center" }}>
            Crear nueva solicitud
          </Text>
        </TouchableOpacity>
      )}

      {user?.role === "admin" && (
        <TouchableOpacity
          onPress={() => router.push("/admin")}
          style={{
            borderWidth: 1,
            borderColor: palette.primary,
            padding: 12,
            borderRadius: 10,
            alignItems: "center",
          }}
        >
          <Text style={{ color: palette.text, textAlign: "center" }}>
            Panel de administración
          </Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity
        onPress={() => {
          if (router.canGoBack()) router.back();
          else
            router.replace(
              user?.role === "client"
                ? "/client/home"
                : user?.role === "admin"
                  ? "/admin"
                  : "/barber/home",
            );
        }}
        style={{
          marginTop: 8,
          borderWidth: 1,
          borderColor: "#555",
          padding: 12,
          borderRadius: 10,
          alignItems: "center",
        }}
      >
        <Text style={{ color: "#aaa", textAlign: "center" }}>Volver</Text>
      </TouchableOpacity>

      {/* ELIMINAR CUENTA — separado del resto */}
      <View
        style={{
          marginTop: 32,
          paddingTop: 20,
          borderTopWidth: 1,
          borderTopColor: "#333",
        }}
      >
        <TouchableOpacity
          onPress={openDeleteModal}
          style={{
            borderWidth: 1,
            borderColor: palette.danger,
            backgroundColor: palette.card,
            padding: 14,
            borderRadius: 10,
            alignItems: "center",
          }}
        >
          <Text style={{ color: palette.danger, fontWeight: "700" }}>
            Eliminar cuenta
          </Text>
        </TouchableOpacity>
      </View>

      <Modal
        visible={showDelete}
        transparent
        animationType="fade"
        onRequestClose={closeDeleteModal}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "#000000cc",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <View
            style={{
              backgroundColor: palette.card,
              borderRadius: 14,
              padding: 20,
              borderWidth: 1,
              borderColor: palette.danger,
            }}
          >
            <Text
              style={{
                color: palette.text,
                fontSize: 20,
                fontWeight: "900",
                marginBottom: 12,
              }}
            >
              Eliminar cuenta
            </Text>
            <Text style={{ color: "#ccc", lineHeight: 21, marginBottom: 16 }}>
              {DELETE_ACCOUNT_TEXT}
            </Text>

            <TextInput
              value={deletePassword}
              onChangeText={(v) => {
                setDeletePassword(v);
                if (deleteError) setDeleteError(null);
              }}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              editable={!deleting}
              placeholder="Tu contraseña"
              placeholderTextColor="#666"
              style={{
                backgroundColor: palette.background,
                borderWidth: 1,
                borderColor: deleteError ? palette.danger : "#444",
                borderRadius: 10,
                padding: 12,
                color: palette.text,
                fontSize: 15,
              }}
            />
            {deleteError && (
              <Text style={{ color: palette.danger, marginTop: 8, fontSize: 13 }}>
                {deleteError}
              </Text>
            )}

            <View style={{ flexDirection: "row", gap: 10, marginTop: 20 }}>
              <TouchableOpacity
                onPress={closeDeleteModal}
                disabled={deleting}
                style={{
                  flex: 1,
                  borderWidth: 1,
                  borderColor: "#555",
                  padding: 14,
                  borderRadius: 10,
                  alignItems: "center",
                  opacity: deleting ? 0.5 : 1,
                }}
              >
                <Text style={{ color: palette.text, fontWeight: "700" }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleDeleteAccount}
                disabled={deleting || !deletePassword}
                style={{
                  flex: 1,
                  backgroundColor: palette.danger,
                  padding: 14,
                  borderRadius: 10,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: deleting || !deletePassword ? 0.5 : 1,
                }}
              >
                {deleting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text
                    style={{ color: "#fff", fontWeight: "900", textAlign: "center" }}
                  >
                    Eliminar definitivamente
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
