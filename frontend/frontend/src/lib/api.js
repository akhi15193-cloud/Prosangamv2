// Small API client for the Prosangam frontend.
//
// This helper centralises all HTTP requests. It:
// - Prefixes relative URLs with the configured API base
// - Automatically attaches the current auth token (if present in localStorage)
//   as a Bearer token in the Authorization header
// - Supports query parameters via a `params` option on GET‑like requests
// - Returns parsed JSON when possible, falling back to text
//
// It is deliberately lightweight and uses the Fetch API so it works both in
// the browser and in simple Node-based tooling.

// Base URL for API requests. When VITE_API_BASE is not defined (e.g. in
// production on Elastic Beanstalk), default to "/api" so that requests are
// made relative to the current host.
const BASE = import.meta.env.VITE_API_BASE || "/api";

/**
 * Read the stored auth token from localStorage.
 *
 * The auth payload is persisted by the app under the key "auth" with the
 * general shape:
 *   { user: {...}, token: "jwt‑here", role: "candidate" }
 *
 * For robustness we also check a few fallbacks in case previous versions
 * stored the token slightly differently.
 */
function getToken() {
  try {
    const raw = localStorage.getItem("auth");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.token) return parsed.token;
      if (parsed?.data?.token) return parsed.data.token;
    }
  } catch {
    // ignore parse errors
  }
  // Fallback: older/simple storage where token is stored directly
  try {
    const direct = localStorage.getItem("token");
    if (direct) return direct;
  } catch {
    // ignore
  }
  return null;
}

/**
 * Core request helper.
 *
 * @param {string} path - relative path (e.g. "/auth/login") or absolute URL
 * @param {object} options - fetch options; supports a `params` key which is
 *                           serialised into the query string.
 */
async function request(path, options = {}) {
  // Clone options so we can safely mutate
  const opts = { ...options };

  // Support a `params` object for query parameters
  let urlPath = path;
  if (opts.params) {
    const usp = new URLSearchParams(opts.params);
    const qs = usp.toString();
    urlPath = `${path}${qs ? (path.includes("?") ? "&" : "?") + qs : ""}`;
    delete opts.params;
  }

  // Build final URL:
  // - If urlPath is absolute (http/https), use as‑is
  // - If it already starts with "/api", use as‑is
  // - Otherwise join BASE and the relative path cleanly
  const url = /^https?:\/\//i.test(urlPath)
    ? urlPath
    : (urlPath.startsWith("/api")
        ? urlPath
        : `${BASE.replace(/\/$/, "")}/${urlPath.replace(/^\//, "")}`);

  // Build headers and inject auth token if one exists and the caller has
  // not explicitly provided an Authorization header.
  const headers = {
    "Content-Type": "application/json",
    ...(opts.headers || {}),
  };

  const token = getToken();
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...opts,
    headers,
    credentials: "include",
  });

  const text = await res.text().catch(() => "");
  let data = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON; leave as plain text
  }

  if (!res.ok) {
    const message =
      (data && data.message) ||
      text ||
      `HTTP ${res.status}`;
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  /**
   * Perform a GET request. Optional options may include `params` and `headers`.
   */
  get: (path, options) => request(path, options || {}),

  /**
   * Perform a POST request. `body` is serialised to JSON.
   */
  post: (path, body, headers = {}) =>
    request(path, {
      method: "POST",
      body: JSON.stringify(body || {}),
      headers,
    }),

  /**
   * Perform a PUT request.
   */
  put: (path, body, headers = {}) =>
    request(path, {
      method: "PUT",
      body: JSON.stringify(body || {}),
      headers,
    }),

  /**
   * Perform a PATCH request.
   */
  patch: (path, body, headers = {}) =>
    request(path, {
      method: "PATCH",
      body: JSON.stringify(body || {}),
      headers,
    }),

  /**
   * Perform a DELETE request.
   */
  delete: (path, headers = {}) =>
    request(path, {
      method: "DELETE",
      headers,
    }),

  // Expose BASE mainly for debugging
  BASE,
};
