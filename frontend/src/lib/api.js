// Every authenticated request goes through here. A 401 means the cookie is no
// longer valid (password changed or reset on another device), so the app is told
// to drop the signed-in state instead of quietly showing stale data. Probes that
// run before anyone is signed in pass notify401: false — with no cookie they
// always answer 401 and that is not a session ending.
export const authFetch = async (path, options = {}, { notify401 = true } = {}) => {
  const res = await fetch(path, { credentials: "include", ...options });
  if (res.status === 401 && notify401) window.dispatchEvent(new Event("ems:session-ended"));
  return res;
};

const api = {
  async request(path, options = {}) {
    const res = await authFetch(path, {
      headers: options.body instanceof FormData ? undefined : { "Content-Type": "application/json" },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      // Callers sometimes need the status, e.g. a 404 from /employees/me means
      // "this account is not an employee" and not a failure.
      const err = new Error(data.message || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  },
  get: (p) => api.request(p),
  post: (p, body) => api.request(p, { method: "POST", body: body instanceof FormData ? body : JSON.stringify(body) }),
  put: (p, body) => api.request(p, { method: "PUT", body: JSON.stringify(body) }),
  del: (p) => api.request(p, { method: "DELETE" }),
};

export default api;
