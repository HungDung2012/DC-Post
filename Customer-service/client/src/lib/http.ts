import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";

const configured = import.meta.env.VITE_API_BASE_URL?.trim();
export const apiBaseUrl = (configured || "http://localhost:18080").replace(
  /\/$/,
  "",
);
const transport = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  timeout: 20000,
});
export const http = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  timeout: 20000,
});
export interface CustomerAccount {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  roles: string[];
}
interface AuthSession {
  accessToken: string;
  expiresAt: string;
  account: CustomerAccount;
}
export interface SessionState {
  status: "loading" | "authenticated" | "anonymous" | "error";
  account: CustomerAccount | null;
  error?: unknown;
  version: number;
}
let state: SessionState = { status: "loading", account: null, version: 0 };
let accessToken: string | null = null;
let csrf: string | null = null;
let csrfPromise: Promise<string> | null = null;
let authTransition = false;
let epoch = 0;
let refreshPromise: Promise<void> | null = null;
let bootstrapped = false;
const listeners = new Set<() => void>();
export const sessionSnapshot = () => state;
export function subscribeSession(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function emit(next: Omit<SessionState, "version">) {
  state = { ...next, version: epoch };
  listeners.forEach((listener) => listener());
}
export function clearSession() {
  epoch++;
  accessToken = null;
  try {
    sessionStorage.removeItem("shipflow.payment-context");
  } catch {
    /* Storage may be disabled. */
  }
  emit({ status: "anonymous", account: null });
}
async function csrfToken() {
  if (csrf) return csrf;
  if (!csrfPromise)
    csrfPromise = transport
      .get<{ token: string }>("/api/v1/auth/csrf")
      .then((response) => {
        csrf = response.data.token;
        return csrf;
      })
      .finally(() => {
        csrfPromise = null;
      });
  return csrfPromise;
}
export async function authPost<T>(path: string, body?: unknown) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const token = await csrfToken();
      return await transport.post<T>(path, body, {
        headers: {
          "X-XSRF-TOKEN": token,
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
      });
    } catch (error) {
      if (
        attempt !== 0 ||
        !axios.isAxiosError(error) ||
        error.response?.status !== 403 ||
        error.response.data?.code !== "CSRF_INVALID"
      )
        throw error;
      csrf = null;
    }
  }
  throw new Error("Không xác minh được phiên bảo mật.");
}
export async function refreshSession() {
  if (!refreshPromise) {
    const current = epoch;
    refreshPromise = (async () => {
      try {
        const { data } = await authPost<AuthSession>("/api/v1/auth/refresh");
        if (current !== epoch) return;
        if (state.account && state.account.id !== data.account.id) {
          epoch++;
          try {
            sessionStorage.removeItem("shipflow.payment-context");
          } catch {
            /* Optional browser storage. */
          }
        }
        accessToken = data.accessToken;
        emit({ status: "authenticated", account: data.account });
      } catch (error) {
        if (current === epoch) {
          if (axios.isAxiosError(error) && error.response?.status === 401)
            clearSession();
          else if (!state.account)
            emit({ status: "error", account: null, error });
        }
        throw error;
      }
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}
export function bootstrapSession() {
  if (bootstrapped) return;
  bootstrapped = true;
  void refreshSession().catch(() => {
    /* Anonymous session is handled by the route guard. */
  });
}
export async function loginSession(email: string, password: string) {
  if (authTransition) throw new Error("Đang xử lý phiên đăng nhập.");
  authTransition = true;
  try {
    await refreshPromise?.catch(() => {});
    const current = ++epoch;
    const { data } = await authPost<AuthSession>("/api/v1/auth/login", {
      email,
      password,
    });
    if (current !== epoch) return;
    accessToken = data.accessToken;
    emit({ status: "authenticated", account: data.account });
  } finally {
    authTransition = false;
  }
}
export async function logoutSession() {
  if (authTransition) throw new Error("Đang xử lý phiên đăng nhập.");
  authTransition = true;
  try {
    await refreshPromise?.catch(() => {});
    await http.post("/api/v1/auth/logout");
    clearSession();
  } finally {
    authTransition = false;
  }
}
type SessionRequest = InternalAxiosRequestConfig & {
  retried?: boolean;
  csrfRetried?: boolean;
  sessionEpoch?: number;
};
http.interceptors.request.use(async (request: SessionRequest) => {
  request.sessionEpoch ??= epoch;
  if (request.sessionEpoch !== epoch)
    throw new axios.CanceledError("Session changed");
  if (accessToken)
    request.headers.set("Authorization", `Bearer ${accessToken}`);
  if (request.url?.startsWith("/api/v1/auth/") && request.method !== "get")
    request.headers.set("X-XSRF-TOKEN", await csrfToken());
  return request;
});
http.interceptors.response.use(
  (response) => {
    if ((response.config as SessionRequest).sessionEpoch !== epoch)
      throw new axios.CanceledError("Session changed");
    return response;
  },
  async (error: AxiosError) => {
    const request = error.config as SessionRequest | undefined;
    if (
      request &&
      request.sessionEpoch === epoch &&
      request.url?.startsWith("/api/v1/auth/") &&
      error.response?.status === 403 &&
      (error.response.data as { code?: string })?.code === "CSRF_INVALID" &&
      !request.csrfRetried
    ) {
      request.csrfRetried = true;
      csrf = null;
      request.headers.set("X-XSRF-TOKEN", await csrfToken());
      return http(request);
    }
    if (
      request?.retried &&
      error.response?.status === 401 &&
      request.sessionEpoch === epoch
    ) {
      clearSession();
      throw error;
    }
    if (
      !request ||
      error.response?.status !== 401 ||
      request.retried ||
      !accessToken ||
      (authTransition && request.url !== "/api/v1/auth/logout") ||
      (request.url?.startsWith("/api/v1/auth/") &&
        request.url !== "/api/v1/auth/logout")
    )
      throw error;
    if (request.sessionEpoch !== epoch) throw error;
    request.retried = true;
    await refreshSession();
    if (!accessToken || request.sessionEpoch !== epoch) throw error;
    request.headers.set("Authorization", `Bearer ${accessToken}`);
    return http(request);
  },
);
