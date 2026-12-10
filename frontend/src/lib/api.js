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


// Load every employee. The server returns at most 200 people in one reply,
// with page and pages fields. Keep asking until the last page, so a list
// never stops at 200 people by mistake. isAlive, when given, stops the
// loop if the caller has gone away or a newer load has started.
export const fetchAllEmployees = async (isAlive) => {
  const all = [];
  let page = 1;
  for (;;) {
    const d = await api.get(`/api/employees?page=${page}&limit=200`);
    if (isAlive && !isAlive()) return null;
    all.push(...(d.employees || []));
    if (!d.pages || page >= d.pages) return all;
    page += 1;
  }
};

// Text for an error shown to the user. An error with no text must not show
// a blank message, so fall back to a clear line.
export const errorText = (e) =>
  (e && typeof e.message === "string" && e.message.trim()) || "Something went wrong. Please try again.";

export default api;
