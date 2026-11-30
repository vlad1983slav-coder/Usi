import axios, { InternalAxiosRequestConfig } from "axios";
import type { Device, UserOut } from "../types";

/**
 * API-клиент.
 * Все запросы идут на /api; в Docker Nginx проксирует /api на бэкенд FastAPI,
 * при локальной разработке (npm run dev) Vite проксирует на http://localhost:8000.
 */
const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";

export const api = axios.create({ baseURL: API_BASE });

// Автоматически прикрепляем JWT-токен из localStorage к каждому запросу
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem("usi_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// При 401 — чистим токен и переводим на страницу логина
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("usi_token");
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

/* ---------- Auth ---------- */
export interface AuthPayload { email: string; password: string; }
export const login = (data: AuthPayload) => api.post("/auth/login", data).then((r) => r.data);
export const register = (data: AuthPayload) => api.post("/auth/register", data).then((r) => r.data);
export const me = () => api.get<UserOut>("/auth/me").then((r) => r.data);

/* ---------- Devices ---------- */
export const listDevices = () => api.get<Device[]>("/devices").then((r) => r.data);
export const createDevice = (name: string) => api.post<Device>("/devices", { name }).then((r) => r.data);
export const getDevice = (id: string) => api.get<Device>(`/devices/${id}`).then((r) => r.data);
export const sendCommand = (id: string, pin: string, value: number | boolean) =>
  api.post(`/devices/${id}/command`, { pin, value }).then((r) => r.data);
export const getTelemetry = (id: string, widgetId?: string, limit = 100) =>
  api.get<any[]>(`/devices/${id}/telemetry`, { params: { widget_id: widgetId, limit } }).then((r) => r.data);
export const getLogs = (id: string) => api.get<any>(`/devices/${id}/logs`).then((r) => r.data);

/* ---------- Widgets ---------- */
export const getWidgets = (id: string) => api.get<any[]>(`/devices/${id}/widgets`).then((r) => r.data);
export const saveWidgets = (id: string, widgets: any[]) =>
  api.post<any[]>(`/devices/${id}/widgets`, { widgets }).then((r) => r.data);

/* ---------- Firmware / OTA ---------- */
export const uploadFirmware = (id: string, file: File) => {
  const fd = new FormData();
  fd.append("file", file);
  return api.post<any>(`/devices/${id}/firmware/upload`, fd, {
    headers: { "Content-Type": "multipart/form-data" },
  }).then((r) => r.data);
};
export const triggerOta = (id: string, version?: string) =>
  api.post<any>(`/devices/${id}/ota/trigger`, { version }).then((r) => r.data);

/* ---------- USB flash (агент esptool.py) ---------- */
export const createUsbFlashJob = (id: string, port: string, baud: number) =>
  api.post<any>(`/devices/${id}/firmware/usb/flash`, { port, baud }).then((r) => r.data);

/** Прямая ссылка на бинарник прошивки (устройство скачивает по HTTP при OTA) */
export const firmwareDownloadUrl = (deviceToken: string) => `${API_BASE}/firmware/${deviceToken}/firmware.bin`;
