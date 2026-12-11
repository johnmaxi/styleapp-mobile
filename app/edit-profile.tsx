// app/edit-profile.tsx — editar los datos del perfil propio (PATCH /auth/profile)
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import api from "../api";
import { CITIES, resolveCity } from "../constants/cities";
import { useAuth, User } from "../context/AuthContext";
import { pickImageOrCamera } from "../utils/imagePicker";
import { getPalette, withAlpha } from "../utils/palette";
import { normalizePhotoUri } from "../utils/photo";

type Gender = "male" | "female";

type FormValues = {
  name: string;
  phone: string;
  city: string;
  neighborhood: string;
  address: string;
  gender: Gender | null;
  email: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\d{7,15}$/;

function initialValues(user: User | null): FormValues {
  return {
    name: user?.name ?? "",
    phone: user?.phone ?? "",
    city: user?.city ? resolveCity(user.city) : "",
    neighborhood: user?.neighborhood ?? "",
    address: user?.address ?? "",
    gender: user?.gender === "male" || user?.gender === "female" ? user.gender : null,
    email: user?.email ?? "",
  };
}

export default function EditProfileScreen() {
  const router = useRouter();
  const { user, updateUser } = useAuth();
  const palette = getPalette(user?.gender);
  const isClient = user?.role === "client";

  // Valores al abrir la pantalla: solo se envía lo que difiera de aquí
  const [initial] = useState<FormValues>(() => initialValues(user));
  const [form, setForm] = useState<FormValues>(initial);
  const [newPhoto, setNewPhoto] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [showCityList, setShowCityList] = useState(false);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const emailChanged =
    form.email.trim().toLowerCase() !== initial.email.trim().toLowerCase();

  // Si la ciudad guardada no está en la lista, se ofrece como primera opción
  const cityOptions =
    initial.city && !CITIES.includes(initial.city)
      ? [initial.city, ...CITIES]
      : CITIES;

  const photoUri = newPhoto ?? normalizePhotoUri(user?.profile_photo);
  const initialLetter = (form.name || user?.email || "?").trim().charAt(0).toUpperCase();

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/profile");
  };

  const handlePickPhoto = () =>
    pickImageOrCamera("Foto de perfil", (b64) => {
      setNewPhoto(b64);
      setPhotoFailed(false);
    });

  const handleSave = async () => {
    if (!user) return;
    const payload: Record<string, string> = {};

    const name = form.name.trim();
    const phone = form.phone.trim();
    const email = form.email.trim().toLowerCase();

    // El backend rechaza toda la petición si un profesional envía name
    if (isClient && name !== initial.name.trim()) {
      if (name.length < 2) {
        Alert.alert("Nombre inválido", "El nombre debe tener al menos 2 caracteres.");
        return;
      }
      payload.name = name;
    }

    if (phone !== initial.phone.trim()) {
      if (!PHONE_RE.test(phone)) {
        Alert.alert("Teléfono inválido", "Usa solo dígitos (de 7 a 15).");
        return;
      }
      payload.phone = phone;
    }

    if (form.city !== initial.city) payload.city = form.city;
    if (form.neighborhood.trim() !== initial.neighborhood.trim())
      payload.neighborhood = form.neighborhood.trim();
    if (form.address.trim() !== initial.address.trim())
      payload.address = form.address.trim();

    if (form.gender && form.gender !== initial.gender) payload.gender = form.gender;

    if (newPhoto) payload.profile_photo = newPhoto;

    if (emailChanged) {
      if (!EMAIL_RE.test(email)) {
        Alert.alert("Correo inválido", "Revisa el formato del correo.");
        return;
      }
      if (!currentPassword) {
        Alert.alert(
          "Contraseña requerida",
          "Para cambiar el correo escribe tu contraseña actual.",
        );
        return;
      }
      payload.email = email;
      payload.current_password = currentPassword;
    }

    if (Object.keys(payload).length === 0) {
      Alert.alert("Sin cambios", "No modificaste ningún dato.");
      return;
    }

    setSaving(true);
    try {
      const res = await api.patch("/auth/profile", payload);
      const { current_password: _omit, ...sent } = payload;
      const fresh: Partial<User> = res.data?.user ?? {};
      // Lo que devuelve el backend manda; lo enviado cubre lo que no devuelva
      await updateUser({ ...(sent as Partial<User>), ...fresh });
      setCurrentPassword("");
      Alert.alert("Perfil actualizado", "Tus datos se guardaron correctamente.", [
        { text: "OK", onPress: goBack },
      ]);
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        "No se pudo guardar. Revisa tu conexión e intenta de nuevo.";
      Alert.alert("No se pudo guardar", String(msg));
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = {
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: withAlpha(palette.primary, "55"),
    borderRadius: 10,
    padding: 12,
    color: palette.text,
    fontSize: 15,
  } as const;

  const Label = ({ text }: { text: string }) => (
    <Text
      style={{
        color: palette.primary,
        fontWeight: "700",
        fontSize: 13,
        marginTop: 14,
        marginBottom: 6,
      }}
    >
      {text}
    </Text>
  );

  const GenderChip = ({ value, text }: { value: Gender; text: string }) => {
    const active = form.gender === value;
    return (
      <TouchableOpacity
        onPress={() => set("gender", value)}
        style={{
          flex: 1,
          padding: 12,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: palette.primary,
          backgroundColor: active ? palette.primary : "transparent",
          alignItems: "center",
        }}
      >
        <Text
          style={{
            color: active ? palette.onPrimary : palette.text,
            fontWeight: "700",
          }}
        >
          {text}
        </Text>
      </TouchableOpacity>
    );
  };

  if (!user) {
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

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity onPress={goBack} style={{ marginBottom: 12 }}>
          <Text style={{ color: palette.primary, fontWeight: "700" }}>← Volver</Text>
        </TouchableOpacity>

        <Text
          style={{
            color: palette.text,
            fontSize: 22,
            fontWeight: "900",
            marginBottom: 16,
          }}
        >
          Editar perfil
        </Text>

        {/* FOTO */}
        <View style={{ alignItems: "center", marginBottom: 8 }}>
          <TouchableOpacity onPress={handlePickPhoto} activeOpacity={0.8}>
            {photoUri && !photoFailed ? (
              <Image
                source={{ uri: photoUri }}
                onError={() => setPhotoFailed(true)}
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
                  backgroundColor: "#444",
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: 2,
                  borderColor: palette.primary,
                }}
              >
                <Text style={{ color: "#fff", fontSize: 36, fontWeight: "700" }}>
                  {initialLetter}
                </Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity onPress={handlePickPhoto} style={{ marginTop: 8 }}>
            <Text style={{ color: palette.primary, fontWeight: "700" }}>
              📷 Cambiar foto
            </Text>
          </TouchableOpacity>
          <Text style={{ color: "#666", fontSize: 11, marginTop: 2 }}>
            JPG/PNG • max 600KB
          </Text>
        </View>

        {/* NOMBRE */}
        <Label text="Nombre" />
        {isClient ? (
          <TextInput
            value={form.name}
            onChangeText={(v) => set("name", v)}
            placeholder="Tu nombre"
            placeholderTextColor="#555"
            style={inputStyle}
          />
        ) : (
          <>
            <View style={{ ...inputStyle, borderColor: "#333", opacity: 0.6 }}>
              <Text style={{ color: palette.text, fontSize: 15 }}>
                🔒 {form.name || "—"}
              </Text>
            </View>
            <Text style={{ color: "#888", fontSize: 12, marginTop: 4 }}>
              Para cambiarlo contacta a soporte
            </Text>
          </>
        )}

        {/* TELÉFONO */}
        <Label text="Teléfono" />
        <TextInput
          value={form.phone}
          onChangeText={(v) => set("phone", v.replace(/\D/g, ""))}
          keyboardType="numeric"
          placeholder="Celular"
          placeholderTextColor="#555"
          maxLength={15}
          style={inputStyle}
        />

        {/* CIUDAD */}
        <Label text="Ciudad" />
        <TouchableOpacity
          onPress={() => setShowCityList((v) => !v)}
          style={{
            ...inputStyle,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Text style={{ color: form.city ? palette.text : "#555", fontSize: 15 }}>
            {form.city || "Selecciona tu ciudad"}
          </Text>
          <Text style={{ color: palette.primary }}>{showCityList ? "▲" : "▼"}</Text>
        </TouchableOpacity>
        {showCityList && (
          <View
            style={{
              borderWidth: 1,
              borderColor: withAlpha(palette.primary, "55"),
              borderRadius: 10,
              marginTop: 4,
              backgroundColor: palette.card,
            }}
          >
            {cityOptions.map((c) => (
              <TouchableOpacity
                key={c}
                onPress={() => {
                  set("city", c);
                  setShowCityList(false);
                }}
                style={{ padding: 12, borderBottomWidth: 1, borderBottomColor: "#222" }}
              >
                <Text
                  style={{
                    color: c === form.city ? palette.primary : palette.text,
                    fontWeight: c === form.city ? "700" : "400",
                  }}
                >
                  {c}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* BARRIO */}
        <Label text="Barrio" />
        <TextInput
          value={form.neighborhood}
          onChangeText={(v) => set("neighborhood", v)}
          placeholder="Barrio"
          placeholderTextColor="#555"
          style={inputStyle}
        />

        {/* DIRECCIÓN */}
        <Label text="Dirección" />
        <TextInput
          value={form.address}
          onChangeText={(v) => set("address", v)}
          placeholder="Ej: Calle 10 # 43-20"
          placeholderTextColor="#555"
          style={inputStyle}
        />

        {/* GÉNERO */}
        <Label text="Género" />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <GenderChip value="male" text="Masculino" />
          <GenderChip value="female" text="Femenino" />
        </View>

        {/* CORREO */}
        <Label text="Correo" />
        <TextInput
          value={form.email}
          onChangeText={(v) => set("email", v)}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="correo@ejemplo.com"
          placeholderTextColor="#555"
          style={inputStyle}
        />
        {emailChanged && (
          <>
            <Label text="Contraseña actual" />
            <TextInput
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry
              autoCapitalize="none"
              placeholder="Necesaria para cambiar el correo"
              placeholderTextColor="#555"
              style={inputStyle}
            />
          </>
        )}

        {/* GUARDAR */}
        <TouchableOpacity
          onPress={handleSave}
          disabled={saving}
          style={{
            backgroundColor: palette.primary,
            padding: 16,
            borderRadius: 12,
            alignItems: "center",
            marginTop: 28,
            opacity: saving ? 0.7 : 1,
          }}
        >
          {saving ? (
            <ActivityIndicator color={palette.onPrimary} />
          ) : (
            <Text style={{ color: palette.onPrimary, fontWeight: "900", fontSize: 16 }}>
              Guardar cambios
            </Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
