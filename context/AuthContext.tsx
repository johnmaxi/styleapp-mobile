// context/AuthContext.tsx
import api from "@/api";
import * as SecureStore from "expo-secure-store";
import { createContext, useContext, useEffect, useState } from "react";

export type UserRole =
  | "client"
  | "barber"
  | "estilista"
  | "admin";

export type User = {
  id: number;
  email: string;
  role: UserRole;
  gender?: "male" | "female";
  name?: string;
  profile_photo?: string;
  rating?: number;
  phone?: string;
  address?: string;
  city?: string;
  neighborhood?: string;
  registration_status?: string;
};

type LoginResult = {
  approval_message: string | null;
};

type AuthContextType = {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  // Mezcla cambios en el usuario actual y los guarda en SecureStore
  updateUser: (partial: Partial<User>) => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      try {
        const savedToken = await SecureStore.getItemAsync("token");
        const savedUser = await SecureStore.getItemAsync("user");

        if (savedToken && savedUser) {
          let parsedUser = null;
          try {
            parsedUser = JSON.parse(savedUser);
          } catch {}

          const isValid =
            parsedUser &&
            parsedUser.id &&
            parsedUser.email &&
            parsedUser.role &&
            [
              "client",
              "barber",
              "estilista",
              "admin",
            ].includes(parsedUser.role);

          if (!isValid) {
            await SecureStore.deleteItemAsync("token").catch(() => {});
            await SecureStore.deleteItemAsync("user").catch(() => {});
            setLoading(false);
            return;
          }

          try {
            const cleanToken = savedToken.replace(/\s+/g, "").trim();
            const res = await api.get("/auth/me", {
              headers: { Authorization: `Bearer ${cleanToken}` },
            });
            const freshUser = res.data?.user || res.data;
            if (freshUser?.id && freshUser?.role) {
              await SecureStore.setItemAsync("user", JSON.stringify(freshUser));
              setToken(cleanToken);
              setUser(freshUser);
            } else {
              throw new Error("invalid");
            }
          } catch {
            await SecureStore.deleteItemAsync("token").catch(() => {});
            await SecureStore.deleteItemAsync("user").catch(() => {});
          }
        }
      } catch {}
      setLoading(false);
    };
    init();
  }, []);

  const login = async (
    email: string,
    password: string,
  ): Promise<LoginResult> => {
    const res = await api.post("/auth/login", { email, password });
    const { token: newToken, user: newUser, approval_message } = res.data;

    const cleanToken = String(newToken).replace(/\s+/g, "").trim();

    // Guardar AMBOS token y user en SecureStore
    await SecureStore.setItemAsync("token", cleanToken);
    await SecureStore.setItemAsync("user", JSON.stringify(newUser));

    setToken(cleanToken);
    setUser(newUser);

    return { approval_message: approval_message || null };
  };

  const updateUser = async (partial: Partial<User>) => {
    if (!user) return;
    const merged: User = { ...user, ...partial };
    setUser(merged);
    try {
      await SecureStore.setItemAsync("user", JSON.stringify(merged));
    } catch {}
  };

  const logout = async () => {
    try {
      await SecureStore.deleteItemAsync("token");
    } catch {}
    try {
      await SecureStore.deleteItemAsync("user");
    } catch {}
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
