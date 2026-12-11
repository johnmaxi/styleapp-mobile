// app/(auth)/forgot-password.tsx
import api from "@/api";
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

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const palette = getPalette();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const handleSend = async () => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      setError("Ingresa tu correo electrónico");
      return;
    }
    if (!trimmed.includes("@")) {
      setError("Correo inválido");
      return;
    }

    setError("");
    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email: trimmed });
      setSent(true);
    } catch {
      setError("Ocurrió un error. Intenta de nuevo.");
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
        {/* Logo / título */}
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
          Recupera tu contraseña
        </Text>

        {sent ? (
          <View style={{ alignItems: "center", gap: 16 }}>
            <Text style={{ fontSize: 48 }}>📧</Text>
            <Text
              style={{
                color: palette.text,
                textAlign: "center",
                fontSize: 16,
                fontWeight: "700",
              }}
            >
              ¡Correo enviado!
            </Text>
            <Text
              style={{
                color: "#aaa",
                textAlign: "center",
                fontSize: 14,
                lineHeight: 20,
              }}
            >
              Si tu correo está registrado, recibirás un enlace para restablecer
              tu contraseña. Revisa también la carpeta de spam.
            </Text>
            <TouchableOpacity
              onPress={() => router.replace("/login")}
              style={{
                marginTop: 16,
                borderWidth: 1,
                borderColor: palette.primary,
                padding: 14,
                borderRadius: 10,
                width: "100%",
              }}
            >
              <Text
                style={{
                  color: palette.primary,
                  textAlign: "center",
                  fontWeight: "700",
                }}
              >
                Volver al inicio de sesión
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <Text
              style={{
                color: palette.text,
                marginBottom: 8,
                fontWeight: "600",
              }}
            >
              Correo electrónico
            </Text>
            <TextInput
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                setError("");
              }}
              placeholder="tu@correo.com"
              placeholderTextColor="#555"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              style={{
                backgroundColor: palette.card,
                color: palette.text,
                borderRadius: 10,
                padding: 14,
                fontSize: 16,
                borderWidth: 1,
                borderColor: error ? "#dd0000" : "#333",
                marginBottom: 6,
              }}
            />
            {error ? (
              <Text
                style={{ color: "#dd0000", fontSize: 13, marginBottom: 12 }}
              >
                {error}
              </Text>
            ) : (
              <View style={{ height: 18 }} />
            )}

            <TouchableOpacity
              onPress={handleSend}
              disabled={loading}
              style={{
                backgroundColor: palette.primary,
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
                  Enviar enlace de recuperación
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.back()}
              style={{ marginTop: 20, alignItems: "center" }}
            >
              <Text style={{ color: "#888", fontSize: 14 }}>
                ← Volver al inicio de sesión
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
