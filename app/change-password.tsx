// app/change-password.tsx
import api from "@/api";
import { useAuth } from "@/context/AuthContext";
import { getPalette } from "@/utils/palette";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

export default function ChangePasswordScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const palette = getPalette(user?.gender);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);

  const handleChange = async () => {
    setError("");
    if (!current || !next || !confirm) {
      setError("Completa todos los campos");
      return;
    }
    if (next.length < 6) {
      setError("La nueva contraseña debe tener al menos 6 caracteres");
      return;
    }
    if (next !== confirm) {
      setError("Las contraseñas no coinciden");
      return;
    }

    setLoading(true);
    try {
      await api.post("/auth/change-password", {
        currentPassword: current,
        newPassword: next,
      });
      setSuccess(true);
    } catch (e: any) {
      const msg =
        e?.response?.data?.message || "Error al cambiar la contraseña";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = (hasError = false) => ({
    backgroundColor: palette.card,
    color: palette.text,
    borderRadius: 10,
    padding: 14,
    fontSize: 15,
    borderWidth: 1,
    borderColor: hasError ? "#dd0000" : "#333",
    flex: 1,
  });

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={{ flex: 1, padding: 24 }}>
        <Text
          style={{
            fontSize: 24,
            fontWeight: "900",
            color: palette.text,
            marginBottom: 4,
          }}
        >
          Cambiar contraseña
        </Text>
        <Text style={{ color: "#888", marginBottom: 28, fontSize: 13 }}>
          Tu nueva contraseña debe tener al menos 6 caracteres.
        </Text>

        {success ? (
          <View style={{ alignItems: "center", gap: 16, marginTop: 40 }}>
            <Text style={{ fontSize: 52 }}>✅</Text>
            <Text
              style={{
                color: palette.text,
                fontSize: 18,
                fontWeight: "700",
                textAlign: "center",
              }}
            >
              Contraseña actualizada
            </Text>
            <TouchableOpacity
              onPress={() => router.back()}
              style={{
                marginTop: 16,
                backgroundColor: palette.primary,
                padding: 14,
                borderRadius: 10,
                width: "100%",
              }}
            >
              <Text
                style={{
                  color: palette.onPrimary,
                  textAlign: "center",
                  fontWeight: "900",
                }}
              >
                Volver al perfil
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Contraseña actual */}
            <Text
              style={{
                color: palette.text,
                fontWeight: "600",
                marginBottom: 6,
              }}
            >
              Contraseña actual
            </Text>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginBottom: 16,
                gap: 8,
              }}
            >
              <TextInput
                value={current}
                onChangeText={(t) => {
                  setCurrent(t);
                  setError("");
                }}
                secureTextEntry={!showCurrent}
                placeholder="••••••••"
                placeholderTextColor="#555"
                style={inputStyle()}
              />
              <TouchableOpacity
                onPress={() => setShowCurrent((v) => !v)}
                style={{ padding: 10 }}
              >
                <Text style={{ color: "#888", fontSize: 18 }}>
                  {showCurrent ? "🙈" : "👁️"}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Nueva contraseña */}
            <Text
              style={{
                color: palette.text,
                fontWeight: "600",
                marginBottom: 6,
              }}
            >
              Nueva contraseña
            </Text>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginBottom: 16,
                gap: 8,
              }}
            >
              <TextInput
                value={next}
                onChangeText={(t) => {
                  setNext(t);
                  setError("");
                }}
                secureTextEntry={!showNext}
                placeholder="••••••••"
                placeholderTextColor="#555"
                style={inputStyle()}
              />
              <TouchableOpacity
                onPress={() => setShowNext((v) => !v)}
                style={{ padding: 10 }}
              >
                <Text style={{ color: "#888", fontSize: 18 }}>
                  {showNext ? "🙈" : "👁️"}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Confirmar */}
            <Text
              style={{
                color: palette.text,
                fontWeight: "600",
                marginBottom: 6,
              }}
            >
              Confirmar nueva contraseña
            </Text>
            <TextInput
              value={confirm}
              onChangeText={(t) => {
                setConfirm(t);
                setError("");
              }}
              secureTextEntry
              placeholder="••••••••"
              placeholderTextColor="#555"
              style={{
                ...inputStyle(next !== confirm && confirm.length > 0),
                marginBottom: 4,
              }}
            />
            {next !== confirm && confirm.length > 0 && (
              <Text style={{ color: "#dd0000", fontSize: 12, marginBottom: 8 }}>
                Las contraseñas no coinciden
              </Text>
            )}

            {/* Error general */}
            {error ? (
              <View
                style={{
                  backgroundColor: "#1a0000",
                  borderWidth: 1,
                  borderColor: "#dd0000",
                  borderRadius: 8,
                  padding: 12,
                  marginTop: 8,
                  marginBottom: 4,
                }}
              >
                <Text style={{ color: "#dd0000", fontSize: 13 }}>{error}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              onPress={handleChange}
              disabled={loading}
              style={{
                backgroundColor: palette.primary,
                padding: 15,
                borderRadius: 10,
                alignItems: "center",
                marginTop: 20,
              }}
            >
              {loading ? (
                <ActivityIndicator color={palette.onPrimary} />
              ) : (
                <Text
                  style={{ color: palette.onPrimary, fontWeight: "900", fontSize: 16 }}
                >
                  Actualizar contraseña
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.back()}
              style={{ marginTop: 16, alignItems: "center" }}
            >
              <Text style={{ color: "#888" }}>Cancelar</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
