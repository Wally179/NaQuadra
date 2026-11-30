import { useAuthStore } from './stores/auth-store';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

let activeRefreshPromise: Promise<boolean> | null = null;

async function refreshSessionTokens(): Promise<boolean> {
  if (activeRefreshPromise) return activeRefreshPromise;

  activeRefreshPromise = (async () => {
    const { refreshToken, setTokens, clearAuth } = useAuthStore.getState();
    if (!refreshToken) {
      clearAuth();
      return false;
    }

    try {
      const refreshRes = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (refreshRes.ok) {
        const data = await refreshRes.json();
        setTokens(data.data.accessToken, data.data.refreshToken);
        return true;
      }

      clearAuth();
      return false;
    } catch {
      clearAuth();
      return false;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

const SKIP_REFRESH_ENDPOINTS = ['/auth/login', '/auth/register', '/auth/refresh'];

export async function authFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = endpoint.startsWith('http') ? endpoint : `/api${endpoint}`;
  const skipRefresh = SKIP_REFRESH_ENDPOINTS.some((path) => endpoint.startsWith(path));

  const getHeaders = () => {
    const headers = new Headers(options.headers);
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const { accessToken } = useAuthStore.getState();
    if (accessToken) {
      headers.set('Authorization', `Bearer ${accessToken}`);
    }
    return headers;
  };

  try {
    let response = await fetch(url, { ...options, headers: getHeaders() });

    // Handle 401 Unauthorized (only for authenticated endpoints, never login/register)
    if (response.status === 401 && !skipRefresh) {
      const refreshed = await refreshSessionTokens();
      if (refreshed) {
        response = await fetch(url, { ...options, headers: getHeaders() });
      } else {
        throw new ApiError(401, 'Sessão expirada. Faça login novamente.');
      }
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const msg = Array.isArray(errorData.message)
        ? errorData.message.join(', ')
        : errorData.message || 'Erro na requisição à API';
      throw new ApiError(response.status, msg);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const text = await response.text();
    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(500, (error as Error).message || 'Erro de conexão');
  }
}
