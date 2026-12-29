import { auth } from './firebase';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5002').replace(/\/$/, '');

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (auth.currentUser) {
    const token = await auth.currentUser.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  health: () => request('/api/health'),
  getIssues: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/api/issues${query ? `?${query}` : ''}`);
  },
  createIssue: (payload) => request('/api/issues', { method: 'POST', body: JSON.stringify(payload) }),
  toggleUpvote: (id) => request(`/api/issues/${id}/upvote`, { method: 'POST' }),
  adminUpdateIssue: (id, payload) =>
    request(`/api/admin/issues/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  adminDeleteIssue: (id) => request(`/api/admin/issues/${id}`, { method: 'DELETE' }),
};
