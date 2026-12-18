import axios from "axios";

export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
export const SOCKET_URL = API_URL.replace(/\/api\/?$/, "");

// sessionStorage = one login per browser tab (handy for testing two users)
const TOKEN_KEY = "concert-token";
export const getToken = () => sessionStorage.getItem(TOKEN_KEY);
export const setToken = (t) => sessionStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => sessionStorage.removeItem(TOKEN_KEY);

const api = axios.create({ baseURL: API_URL, timeout: 15000 });

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const isAuthCall = err.config?.url?.startsWith("/auth/");
    if (err.response?.status === 401 && !isAuthCall) {
      clearToken();
      window.dispatchEvent(new Event("auth:expired"));
    }
    return Promise.reject(err);
  }
);

export function errorMessage(err) {
  return (
    err?.response?.data?.error ||
    (err?.code === "ERR_NETWORK" ? "Cannot reach the server" : err?.message) ||
    "Something went wrong"
  );
}

export function newIdempotencyKey() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export const formatINR = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
export const naturalCompare = (a, b) => a.localeCompare(b, undefined, { numeric: true });

export default api;

// Loads Razorpay's checkout script only when a payment starts (no npm package needed)
export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export const formatDate = (iso) =>
  new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
export const formatTime = (iso) =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
export const formatDateTime = (iso) => `${formatDate(iso)}, ${formatTime(iso)}`;

export function parseLabel(label) {
  const [section, row, number] = String(label).split("-");
  return { section, row: Number(row), number: Number(number) };
}

// Opens Google Maps at the venue (no API key needed)
export function buildMapUrl({ venueName, address, city, mapUrl }) {
  if (mapUrl) return mapUrl;
  const query = [venueName, address, city].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

// "open" | "upcoming" | "closed" | "cancelled" (the server enforces this too)
export function bookingStateOf(show, now = Date.now()) {
  if (show.status === "cancelled") return "cancelled";
  if (now < new Date(show.bookingOpensAt).getTime()) return "upcoming";
  if (now >= new Date(show.bookingDeadline).getTime()) return "closed";
  return "open";
}

// Date or ISO string -> value for <input type="datetime-local">
export function toLocalInput(value) {
  const d = new Date(value);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function formatCountdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${sec}s`;
  return `${m}m ${sec}s`;
}

// Address of a concert's picture (empty when it has none). ?v= refreshes the browser cache after a new upload.
export const posterUrl = (show) =>
  show?.imageVersion ? `${API_URL}/shows/${show.showId}/image?v=${show.imageVersion}` : "";