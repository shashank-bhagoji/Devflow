export const BACKEND_URL =
  import.meta.env.VITE_API_URL !== undefined
    ? import.meta.env.VITE_API_URL
    : import.meta.env.DEV
    ? 'http://localhost:8000'
    : '';
const API_BASE = `${BACKEND_URL}/api/v1`;

const ACCESS_TOKEN_KEY = 'devflow_access_token';
const LEGACY_REFRESH_KEY = 'devflow_refresh_token';
const LEGACY_USER_KEY = 'devflow_current_user';

export class ApiClient {
  private static token: string | null = localStorage.getItem(ACCESS_TOKEN_KEY);

  static setToken(token: string | null) {
    this.token = token;
    if (token) {
      localStorage.setItem(ACCESS_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(ACCESS_TOKEN_KEY);
    }
    // Never store refresh tokens in localStorage (managed via HttpOnly cookie)
    localStorage.removeItem(LEGACY_REFRESH_KEY);
  }

  static setTokens(accessToken: string | null, _refreshToken?: string | null) {
    this.setToken(accessToken);
  }

  static getToken(): string | null {
    return this.token || localStorage.getItem(ACCESS_TOKEN_KEY);
  }

  static clearTokens() {
    this.token = null;
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(LEGACY_REFRESH_KEY);
    localStorage.removeItem(LEGACY_USER_KEY);
  }

  static async logout(): Promise<void> {
    try {
      await fetch(`${BACKEND_URL}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // ignore network error on logout
    } finally {
      this.clearTokens();
    }
  }

  static async refreshAccessToken(): Promise<string | null> {
    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        this.clearTokens();
        return null;
      }
      const json = await res.json();
      const newAccess = json.data?.accessToken;
      if (newAccess) {
        this.setToken(newAccess);
        return newAccess;
      }
    } catch {
      return null;
    }
    return null;
  }

  static async authFetch(path: string, options: RequestInit = {}): Promise<Response> {
    const makeRequest = (token: string | null) => {
      const headers: Record<string, string> = {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers as Record<string, string>),
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const url = path.startsWith('http') ? path : `${BACKEND_URL}${path}`;
      return fetch(url, { ...options, credentials: 'include', headers });
    };

    let response = await makeRequest(this.getToken());
    if (response.status === 401) {
      const refreshed = await this.refreshAccessToken();
      if (refreshed) {
        response = await makeRequest(refreshed);
      }
    }
    return response;
  }

  static async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const response = await this.authFetch(`${API_BASE}${endpoint}`, options);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data?.error?.message || data?.message || 'Request failed');
    }

    return data.data;
  }
}
