// app/index.tsx
import { View, ActivityIndicator } from "react-native";
import { getPalette } from "@/utils/palette";

export default function Index() {
  return (
    <View style={{ flex: 1, backgroundColor: "#0d0d0d", justifyContent: "center", alignItems: "center" }}>
      <ActivityIndicator color={getPalette().primary} size="large" />
    </View>
  );
}
