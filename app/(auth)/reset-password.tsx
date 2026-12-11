// app/(auth)/reset-password.tsx
import api from "@/api";
import { getPalette } from "@/utils/palette";
import { useLocalSearchParams, useRouter } from "expo-router";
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

export default function ResetPasswordScreen() {
  const router = useRouter();
  const palette = getPalette();
  const { token } = useLocalSearchParams<{ token: string }>();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleReset = async () => {
    setError("");
    if (!newPassword || !confirmPassword) {
      setError("Completa ambos campos");
      return;
    }
    if (newPassword.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Las contraseñas no coinciden");
      return;
    }
    if (!token) {
      setError("Token inválido. Solicita un nuevo enlace.");
      return;
    }

    setLoading(true);
    try {
      await api.post("/auth/reset-password", { token, newPassword });
      setSuccess(true);
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setError(msg || "Error al restablecer. El enlace puede haber expirado.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={{ flex: 1, justifyContent: "center", padding: 28 }}>
        <Text
          style={{
            fontSize: 32,
            fontWeight: "900",
            color: palette.primary,
            textAlign: "center",
            marginBottom: 8,
          }}
        >
          StyleApp
        </Text>
        <Text
          style={{
            color: "#aaa",
            textAlign: "center",
            marginBottom: 36,
            fontSize: 14,
          }}
        >
          Nueva contraseña
        </Text>

        {success ? (
          <View style={{ alignItems: "center", gap: 16 }}>
            <Text style={{ fontSize: 48 }}>✅</Text>
            <Text
              style={{
                color: palette.text,
                textAlign: "center",
                fontSize: 18,
                fontWeight: "900",
              }}
            >
              ¡Contraseña actualizada!
            </Text>
            <Text style={{ color: "#aaa", textAlign: "center", fontSize: 14 }}>
              Ya puedes iniciar sesión con tu nueva contraseña.
            </Text>
            <TouchableOpacity
              onPress={() => router.replace("/login")}
              style={{
                marginTop: 16,
                backgroundColor: palette.primary,
                padding: 15,
                borderRadius: 10,
                width: "100%",
                alignItems: "center",
              }}
            >
              <Text style={{ color: palette.onPrimary, fontWeight: "900", fontSize: 16 }}>
                Ir al inicio de sesión
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {!token && (
              <View
                style={{
                  backgroundColor: "#2a0a0a",
                  borderRadius: 10,
                  padding: 14,
                  marginBottom: 20,
                  borderWidth: 1,
                  borderColor: "#dd0000",
                }}
              >
                <Text style={{ color: "#EF4444", textAlign: "center" }}>
                  Enlace inválido. Solicita un nuevo correo de recuperación.
                </Text>
              </View>
            )}

            {/* Nueva contraseña */}
            <Text
              style={{ color: palette.text, marginBottom: 8, fontWeight: "600" }}
            >
              Nueva contraseña
            </Text>
            <View style={{ position: "relative", marginBottom: 6 }}>
              <TextInput
                value={newPassword}
                onChangeText={(t) => { setNewPassword(t); setError(""); }}
                placeholder="Mínimo 6 caracteres"
                placeholderTextColor="#555"
                secureTextEntry={!showNew}
                autoCapitalize="none"
                autoCorrect={false}
                style={{
                  backgroundColor: palette.card,
                  color: palette.text,
                  borderRadius: 10,
                  padding: 14,
                  paddingRight: 50,
                  fontSize: 16,
                  borderWidth: 1,
                  borderColor: error ? "#dd0000" : "#333",
                }}
              />
              <TouchableOpacity
                onPress={() => setShowNew(!showNew)}
                style={{ position: "absolute", right: 14, top: 14 }}
              >
                <Text style={{ fontSize: 20 }}>{showNew ? "🙈" : "👁️"}</Text>
              </TouchableOpacity>
            </View>

            {/* Confirmar contraseña */}
            <Text
              style={{
                color: palette.text,
                marginBottom: 8,
                marginTop: 12,
                fontWeight: "600",
              }}
            >
              Confirmar contraseña
            </Text>
            <View style={{ position: "relative", marginBottom: 6 }}>
              <TextInput
                value={confirmPassword}
                onChangeText={(t) => { setConfirmPassword(t); setError(""); }}
                placeholder="Repite la contraseña"
                placeholderTextColor="#555"
                secureTextEntry={!showConfirm}
                autoCapitalize="none"
                autoCorrect={false}
                style={{
                  backgroundColor: palette.card,
                  color: palette.text,
                  borderRadius: 10,
                  padding: 14,
                  paddingRight: 50,
                  fontSize: 16,
                  borderWidth: 1,
                  borderColor: error ? "#dd0000" : "#333",
                }}
              />
              <TouchableOpacity
                onPress={() => setShowConfirm(!showConfirm)}
                style={{ position: "absolute", right: 14, top: 14 }}
              >
                <Text style={{ fontSize: 20 }}>{showConfirm ? "🙈" : "👁️"}</Text>
              </TouchableOpacity>
            </View>

            {error ? (
              <Text style={{ color: "#dd0000", fontSize: 13, marginBottom: 8 }}>
                {error}
              </Text>
            ) : (
              <View style={{ height: 18 }} />
            )}

            <TouchableOpacity
              onPress={handleReset}
              disabled={loading || !token}
              style={{
                backgroundColor: token ? palette.primary : "#333",
                padding: 15,
                borderRadius: 10,
                alignItems: "center",
                marginTop: 4,
              }}
            >
              {loading ? (
                <ActivityIndicator color={palette.onPrimary} />
              ) : (
                <Text
                  style={{ color: palette.onPrimary, fontWeight: "900", fontSize: 16 }}
                >
                  Restablecer contraseña
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.replace("/(auth)/forgot-password")}
              style={{ marginTop: 20, alignItems: "center" }}
            >
              <Text style={{ color: "#888", fontSize: 14 }}>
                ← Solicitar nuevo enlace
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
