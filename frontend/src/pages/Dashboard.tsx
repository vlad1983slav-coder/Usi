import React from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  getDevice,
  getTelemetry,
  saveWidgets,
  sendCommand,
} from "../services/api";
import type { Widget } from "../types";
import { Canvas } from "../components/Canvas";
import { WidgetPalette } from "../components/WidgetPalette";
import { PropertiesPanel } from "../components/PropertiesPanel";
import { LayoutDashboard, ArrowLeft, Save } from "lucide-react";

const POLL_MS = 3000;       // опрос телеметрии
const STATUS_MS = 5000;     // опрос онлайн-статуса (MQTT Last Will)
const HISTORY_LIMIT = 60;   // точки графика в памяти

interface Point { timestamp: string; value: number }

export default function Dashboard() {
  const { deviceId } = useParams<{ deviceId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  if (!deviceId) {
    return (
      <div className="flex h-screen items-center justify-center">
        <p className="text-gray-600">Устройство не выбрано</p>
      </div>
    );
  }

  const [device, setDevice] = React.useState<any>(null);
  const [widgets, setWidgets] = React.useState<Widget[]>([]);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [latestTelemetry, setLatestTelemetry] = React.useState<Record<string, string>>({});
  const [history, setHistory] = React.useState<Record<string, Point[]>>({});
  const [online, setOnline] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  // При смене устройства — загрузить конфигурацию виджетов
  React.useEffect(() => {
    if (!deviceId) return;
    setLoading(true);
    getDevice(deviceId)
      .then((d: any) => {
        setDevice(d);
        setOnline(!!d.online);
        setWidgets(
          (d.widgets || []).map((w: any) => ({
            ...w,
            x: w.position_x ?? 0,
            y: w.position_y ?? 0,
            width: w.width ?? 150,
            height: w.height ?? 110,
          }))
        );
        loadTelemetry();
      })
      .catch(() => navigate("/devices"))
      .finally(() => setLoading(false));
  }, [deviceId, navigate]);

  // Текущая телеметрия + история для графиков
  const loadTelemetry = async () => {
    if (!deviceId) return;
    try {
      const rows = await getTelemetry(deviceId, undefined, 200);
      const latest: Record<string, string> = {};
      const hist: Record<string, Point[]> = {};
      rows.forEach((r: any) => {
        const wid = r.widget_id;
        if (!wid) return;
        latest[wid] = r.value;
        const v = Number(r.value);
        if (!hist[wid]) hist[wid] = [];
        if (!Number.isNaN(v)) hist[wid].push({ timestamp: r.timestamp, value: v });
      });
      setLatestTelemetry(latest);
      setHistory(
        Object.fromEntries(
          Object.entries(hist).map(([wid, pts]) => [wid, pts.slice(-HISTORY_LIMIT)])
        )
      );
    } catch (e) {
      console.error(e);
    }
  };

  // Опросы: телеметрия и статус устройства
  React.useEffect(() => {
    if (!deviceId) return;
    const t1 = setInterval(loadTelemetry, POLL_MS);
    const t2 = setInterval(() => {
      getDevice(deviceId).then((d: any) => setOnline(!!d.online)).catch(() => {});
    }, STATUS_MS);
    return () => { clearInterval(t1); clearInterval(t2); };
  }, [deviceId]);

  // Сохранение конфигурации виджетов (debounce 700 мс)
  const saveDebounced = React.useRef<(ws: Widget[]) => void>(
    (ws) => {
      setSaving(true);
      saveWidgets(deviceId!, ws)
        .then(() => {})
        .catch(() => {})
        .finally(() => setSaving(false));
    }
  );

  const onWidgetsChange = React.useCallback((next: Widget[]) => {
    setWidgets(next);
    saveDebounced.current(next);
  }, [deviceId]);

  const onCommand = (pin: string, value: number) => {
    sendCommand(deviceId!, pin, value).catch((e) => console.error("command failed", e));
  };

  const selectedWidget = widgets.find((w) => w.id === selectedId) ?? null;

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-2">
          <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
          <p className="text-sm text-gray-600">Загрузка дашборда…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Шапка */}
      <header className="h-16 border-b border-gray-200 bg-white px-6 flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-3">
          <Link to="/devices" className="text-gray-400 hover:text-gray-600">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                online ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full mr-1 ${online ? "bg-green-500" : "bg-gray-400"}`} />
              {device?.name || "Устройство"}
            </span>
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
              online ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
            }`}>
              {online ? "Онлайн (MQTT)" : "Оффлайн"}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/devices"
            className="text-xs text-gray-500 hover:text-blue-600 underline"
          >
            Все устройства
          </Link>
          <button
            onClick={() => { navigate("/login"); }}
            className="text-xs text-red-600 hover:text-red-800"
          >
            Выйти ({user?.email})
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-hidden flex">
        {/* Холст + виджеты */}
        <div className="flex-1 overflow-y-auto bg-gray-50 p-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <LayoutDashboard className="w-5 h-5 text-blue-600" />
              <h2 className="text-base font-semibold text-gray-800">Редактор интерфейса</h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">Виджетов: {widgets.length}</span>
              <button
                disabled={saving}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 disabled:opacity-60 transition"
              >
                <Save className="w-3 h-3" /> Сохранить
              </button>
            </div>
          </div>

          <Canvas
            deviceId={deviceId}
            widgets={widgets}
            selectedId={selectedId}
            onWidgetSelect={setSelectedId}
            onWidgetsChange={onWidgetsChange}
            online={online}
            latestTelemetry={latestTelemetry}
            history={history}
            onCommand={onCommand}
          />
        </div>

        {/* Правая панель: палитра + свойства */}
        <aside className="w-[520px] border-l border-gray-200 bg-white flex flex-col shrink-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            <WidgetPalette />
            <PropertiesPanel
              widget={selectedWidget}
              onUpdate={(w) => setWidgets(widgets.map((x) => (x.id === w.id ? w : x)))}
              onDelete={(id) => {
                setWidgets(widgets.filter((x) => x.id !== id));
                setSelectedId(null);
              }}
              onSaveAll={(ws) => {
                setWidgets(ws);
                saveDebounced.current(ws);
              }}
              allWidgets={widgets}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
