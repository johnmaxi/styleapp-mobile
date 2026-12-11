// app/index.tsx
// RedirectGuard en _layout.tsx maneja la navegación
// Este archivo solo existe para que Expo Router tenga una ruta raíz
import { useAuth } from "@/context/AuthContext";
import { getPalette } from "@/utils/palette";
import { ActivityIndicator, View } from "react-native";

export default function Index() {
  const { user } = useAuth();
  const palette = getPalette(user?.gender);
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#0d0d0d",
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <ActivityIndicator color={palette.primary} size="large" />
    </View>
  );
}
