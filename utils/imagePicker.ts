// utils/imagePicker.ts
// Selector de fotos compartido (registro y edición de perfil).
// Comprime con quality 0.35 y rechaza imágenes de más de ~600 KB.
import * as ImagePicker from "expo-image-picker";
import { Alert } from "react-native";

// Largo máximo del base64 (~600 KB de imagen; base64 ocupa 4/3 del binario)
export const MAX_IMAGE_B64 = 800 * 1024;

export async function pickImage(label: string, onDone: (b64: string) => void) {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert("Permiso requerido", "Activa el acceso a la galeria en Configuracion");
    return;
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsEditing: true, aspect: [1, 1], quality: 0.35, base64: true,
  });
  if (result.canceled || !result.assets?.[0]?.base64) return;
  const b64 = result.assets[0].base64!;
  if (b64.length > MAX_IMAGE_B64) {
    Alert.alert("Imagen muy grande", `Tamano: ~${Math.round(b64.length * 0.75 / 1024)}KB. Maximo: 600KB`);
    return;
  }
  onDone(`data:image/jpeg;base64,${b64}`);
}

export async function pickImageOrCamera(label: string, onDone: (b64: string) => void) {
  Alert.alert(label, "Selecciona la fuente", [
    {
      text: "Camara",
      onPress: async () => {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) { Alert.alert("Permiso requerido", "Activa la camara"); return; }
        const result = await ImagePicker.launchCameraAsync({
          allowsEditing: true, aspect: [1, 1], quality: 0.35, base64: true,
        });
        if (result.canceled || !result.assets?.[0]?.base64) return;
        const b64 = result.assets[0].base64!;
        if (b64.length > MAX_IMAGE_B64) {
          Alert.alert("Imagen muy grande", `~${Math.round(b64.length * 0.75 / 1024)}KB. Max: 600KB`);
          return;
        }
        onDone(`data:image/jpeg;base64,${b64}`);
      },
    },
    { text: "Galeria",  onPress: () => pickImage(label, onDone) },
    { text: "Cancelar", style: "cancel" },
  ]);
}
