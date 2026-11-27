const defaultApiUrl = import.meta.env.PROD
  ? "https://pharmacyapp-jet.vercel.app/api"
  : "http://localhost:7000/api";
const API_BASE_URL = (import.meta.env.VITE_API_URL || defaultApiUrl).replace(
  /\/+$/,
  "",
);

export function apiUrl(path) {
  return `${API_BASE_URL}/${path.replace(/^\/+/, "")}`;
}
