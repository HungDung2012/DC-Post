import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  bootstrapSession,
  clearSession,
  loginSession,
  logoutSession,
  sessionSnapshot,
  subscribeSession,
  type SessionState,
} from "@/lib/http";

const AuthContext = createContext<
  | (SessionState & {
      login: typeof loginSession;
      logout: typeof logoutSession;
      clearSession: typeof clearSession;
    })
  | null
>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot);
  const queryClient = useQueryClient();
  useEffect(() => {
    bootstrapSession();
  }, []);
  useEffect(() => {
    let previous = sessionSnapshot().version;
    return subscribeSession(() => {
      const next = sessionSnapshot().version;
      if (next !== previous) {
        void queryClient.cancelQueries();
        queryClient.clear();
        previous = next;
      }
    });
  }, [queryClient]);
  return (
    <AuthContext.Provider
      value={{
        ...session,
        login: loginSession,
        logout: logoutSession,
        clearSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("AuthProvider is required");
  return context;
}
