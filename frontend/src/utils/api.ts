const BASE_URL = '/api';

export function getToken(): string | null {
  return localStorage.getItem('contesthub_token');
}

export function setToken(token: string) {
  localStorage.setItem('contesthub_token', token);
}

export function removeToken() {
  localStorage.removeItem('contesthub_token');
  localStorage.removeItem('contesthub_user');
}

export function getUser(): any | null {
  const user = localStorage.getItem('contesthub_user');
  return user ? JSON.parse(user) : null;
}

export function setUser(user: any) {
  localStorage.setItem('contesthub_user', JSON.stringify(user));
}

async function request(url: string, method: string, data?: any) {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const config: RequestInit = {
    method,
    headers,
  };

  if (data) {
    config.body = JSON.stringify(data);
  }

  const res = await fetch(`${BASE_URL}${url}`, config);
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error! status: ${res.status}`);
  }

  // Handle stream responses like calendars
  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('text/calendar')) {
    return res.text();
  }

  return res.json().catch(() => ({}));
}

export const api = {
  get: (url: string) => request(url, 'GET'),
  post: (url: string, data?: any) => request(url, 'POST', data),
};
