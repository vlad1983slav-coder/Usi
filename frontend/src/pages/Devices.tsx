import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  listDevices,
  createDevice,
  uploadFirmware,
  triggerOta,
  createUsbFlashJob,
} from "../services/api";
import { Plus, Wifi, Upload, AlertCircle, RotateCcw, Command, Mic, Play } from "lucide-react";
import type { Device } from "../types";

/**
 * Страница устройств: список, добавление устройства, загрузка прошивки,
 * запуск OTA и (опционально) создание задачи на USB-прошивку через агент esptool.py.
 */
export default function Devices() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [devices, setDevices] = React.useState<Device[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [toast, setToast] = React.useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Выбранное устройство для операций с прошивкой
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [firmwareFile, setFirmwareFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [uploadedUrl, setUploadedUrl] = React.useState<string | null>(null);
  const [usbPort, setUsbPort] = React.useState("/dev/ttyUSB0");

  const show = (kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 5000);
  };

  const fetchDevices = async () => {
    try {
      setDevices(await listDevices());
    } catch (e) {
      console.error(e);
    }
  };

  React.useEffect(() => {
    fetchDevices();
    const t = setInterval(fetchDevices, 5000); // онлайн-статус обновляется через MQTT Last Will
    return () => clearInterval(t);
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setLoading(true);
    try {
      await createDevice(newName.trim());
      setNewName("");
      await fetchDevices();
      show("ok", "Устройство добавлено");
    } catch (err: any) {
      show("err", err.response?.data?.detail || "Ошибка создания");
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setFirmwareFile(file);
    setUploadedUrl(null);
  };

  const handleUpload = async () => {
    if (!selectedId || !firmwareFile) return;
    setUploading(true);
    try {
      const res = await uploadFirmware(selectedId, firmwareFile);
      setUploadedUrl(res.url);
      show("ok", "Прошивка загружена на сервер");
    } catch (err: any) {
      show("err", err.response?.data?.detail || "Ошибка загрузки");
    } finally {
      setUploading(false);
    }
  };

  const handleOta = async () => {
    if (!selectedId || !uploadedUrl) return;
    try {
      await triggerOta(selectedId);
      show("ok", "Команда OTA отправлена устройству (MQTT)");
      setUploadedUrl(null);
      setFirmwareFile(null);
    } catch (err: any) {
      show("err", err.response?.data?.detail || "Ошибка OTA");
    }
  };

  const handleUsbFlash = async () => {
    if (!selectedId) return;
    try {
      await createUsbFlashJob(selectedId, usbPort, 115200);
      show("ok", "Задача USB-прошивки отправлена агенту esptool.py");
    } catch (err: any) {
      show("err", err.response?.data?.detail || "Ошибка создания задачи USB");
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Сайдбар */}
      <aside className="w-72 border-r border-gray-200 bg-white flex flex-col shrink-0">
        <div className="p-6 flex items-center gap-2">
          <div className="w-8 h-8 bg-blue-600 rounded flex items-center justify-center">
            <Command className="w-5 h-5 text-white" />
          </div>
          <span className="font-bold text-gray-800 text-sm">USI IoT</span>
        </div>
        <nav className="flex-1 px-4 space-y-1">
          <a
            href="/devices"
            className="flex items-center gap-3 px-3 py-2 rounded-lg bg-blue-100 text-blue-700 font-medium"
          >
            <Mic className="w-4 h-4" /> Устройства
          </a>
          <a
            href="/terminal"
            className="flex items-center gap-3 px-3 py-2 rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition"
          >
            <Play className="w-4 h-4" /> Терминал
          </a>
        </nav>
        <div className="p-4 border-t border-gray-100">
          <p className="text-xs text-gray-500 mb-2">Пользователь</p>
          <p className="text-sm font-medium truncate">{user?.email}</p>
          <button
            onClick={() => { logout(); navigate("/login"); }}
            className="mt-3 w-full py-2 text-sm text-red-600 hover:text-red-800"
          >
            Выйти
          </button>
        </div>
      </aside>

      {/* Основная область */}
      <main className="flex-1 overflow-y-auto p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-bold text-gray-800">Устройства</h1>
            <p className="text-sm text-gray-500">
              Управление подключёнными устройствами и прошивками
            </p>
          </div>
          <Link
            to="/dashboard/placeholder"
            className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-semibold hover:bg-green-700 transition hidden"
          >
            Дашборд
          </Link>
        </div>

        {/* Карточка добавления устройства */}
        <div className="bg-white rounded-xl shadow border border-gray-200 p-5 mb-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
            <Plus className="w-4 h-4" /> Добавить устройство
          </h3>
          <form onSubmit={handleCreate} className="flex gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Название устройства (например, Salon)"
              className="flex-1 px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
            <button
              type="submit"
              disabled={loading || !newName.trim()}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold disabled:opacity-60"
            >
              {loading ? "…" : "Добавить"}
            </button>
          </form>
        </div>

        {/* Список устройств */}
        <div className="bg-white rounded-xl shadow border border-gray-200 overflow-hidden">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Название</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Токен устройства</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Статус</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Последний сигнал</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Прошивка</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Дашборд</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((device) => (
                <tr key={device.id} className="border-b border-gray-100 hover:bg-gray-50 last:border-0">
                  <td className="px-4 py-3 text-sm font-medium">{device.name}</td>
                  <td className="px-4 py-3 text-xs font-mono text-gray-500 truncate max-w-xs">
                    {device.device_token}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                      device.online
                        ? "bg-green-100 text-green-700"
                        : "bg-gray-100 text-gray-500"
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${device.online ? "bg-green-500" : "bg-gray-400"}`} />
                      {device.online ? "Онлайн" : "Оффлайн"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {device.last_seen ? new Date(device.last_seen).toLocaleString("ru-RU") : "—"}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {device.firmware_version || "—"}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/dashboard/${device.id}`}
                      className="text-sm text-blue-600 hover:underline font-medium"
                    >
                      Открыть
                    </Link>
                  </td>
                </tr>
              ))}
              {devices.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500 text-sm">
                    Устройств пока нет. Добавьте первое выше, затем настройте его в дашборде.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Загрузка прошивки / OTA */}
        <div className="mt-6 bg-white rounded-xl shadow border border-gray-200 p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
            <Upload className="w-4 h-4" /> Обновление прошивки (OTA по Wi-Fi)
          </h3>
          <p className="text-xs text-gray-500 mb-3">
            Выберите устройство, загрузите .bin/.hex на сервер и отправьте команду обновления.
            Устройство получит команду по MQTT и скажет прошивку сама.
          </p>

          <div className="flex gap-3 mb-3">
            <select
              value={selectedId ?? ""}
              onChange={(e) => setSelectedId(e.target.value || null)}
              disabled={devices.length === 0}
              className="flex-1 px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-gray-50"
            >
              <option value="">— устройство —</option>
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.device_token.slice(0, 8)}…)
                </option>
              ))}
            </select>
            <input
              type="file"
              accept=".bin,.hex"
              onChange={handleFileChange}
              disabled={!selectedId || uploading}
              className="px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div className="flex gap-2">
            <button
              onClick={handleUpload}
              disabled={!selectedId || !firmwareFile || uploading}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold disabled:opacity-60"
            >
              {uploading ? "Загрузка…" : "Загрузить на сервер"}
            </button>
            {uploadedUrl && (
              <button
                onClick={handleOta}
                className="px-4 py-2 bg-amber-600 text-white rounded-lg text-sm font-semibold hover:bg-amber-700"
              >
                <RotateCcw className="w-4 h-4 mr-1" /> OTA обновление
              </button>
            )}
          </div>
          {uploadedUrl && (
            <p className="mt-2 text-xs text-gray-500">
              Ссылка на прошивку: <code className="text-blue-600 break-all">{uploadedUrl}</code>
            </p>
          )}

          {/* USB-прошивка через локальный агент */}
          <div className="mt-6 pt-4 border-t border-gray-100">
            <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">
              Прошивка через USB (агент esptool.py на ПК)
            </h4>
            <p className="text-xs text-gray-500 mb-3">
              Для прямой прошивки через COM-порт запустите usb-flasher на компьютере с подключённым устройством.
            </p>
            <div className="flex gap-2">
              <input
                value={usbPort}
                onChange={(e) => setUsbPort(e.target.value)}
                placeholder="COM-порт (COM3 / /dev/ttyUSB0)"
                className="flex-1 px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
              <button
                onClick={handleUsbFlash}
                disabled={!selectedId}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg text-sm font-semibold disabled:opacity-50 hover:bg-gray-300"
              >
                <Mic className="w-4 h-4 mr-1.5" /> Запустить USB-флашинг
              </button>
            </div>
            <p className="mt-2 text-[10px] text-gray-400">
              Альтернатива без агента: Web Serial API прямо из браузера (Chrome/Edge).
            </p>
          </div>
        </div>

        {toast && (
          <div
            className={`fixed bottom-4 right-4 px-4 py-3 rounded-lg shadow-lg text-white flex items-center gap-3 animate-in fade-in slide-in-from-right-4 duration-300 ${
              toast.kind === "ok" ? "bg-green-600" : "bg-red-600"
            }`}
          >
            {toast.kind === "ok" ? <Wifi className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
            <span className="text-sm">{toast.text}</span>
          </div>
        )}
      </main>
    </div>
  );
}
