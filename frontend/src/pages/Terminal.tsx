import React from "react";
import { listDevices, getLogs, sendCommand } from "../services/api";
import { Terminal as TerminalIcon, Send } from "lucide-react";
import type { Device } from "../types";

const POLL_MS = 2000;

export default function Terminal() {
  const [devices, setDevices] = React.useState<Device[]>([]);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [logs, setLogs] = React.useState<string[]>([]);
  const [pin, setPin] = React.useState("V1");
  const [value, setValue] = React.useState("1");
  const [sending, setSending] = React.useState(false);

  React.useEffect(() => {
    listDevices().then(setDevices).catch(() => {});
  }, []);

  const loadLogs = async () => {
    if (!selectedId) return;
    try {
      const res = await getLogs(selectedId);
      setLogs((res.logs || []).slice().reverse()); // новые сверху
    } catch (e) {
      console.error(e);
    }
  };

  React.useEffect(() => {
    loadLogs();
    const t = setInterval(loadLogs, POLL_MS);
    return () => clearInterval(t);
  }, [selectedId]);

  const send = async () => {
    if (!selectedId) return;
    setSending(true);
    try {
      await sendCommand(selectedId, pin, Number(value));
      setLogs((prev) => [`[TX] ${pin} -> ${value}`, ...prev]);
    } catch (e: any) {
      setLogs((prev) => [`[ERR] ${e.response?.data?.detail || e.message}`, ...prev]);
    } finally {
      setSending(false);
    }
  };

  const quick = (v: number) => {
    setValue(String(v));
    send();
  };

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <header className="h-16 border-b border-gray-200 bg-white px-6 flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-gray-200 rounded flex items-center justify-center">
            <TerminalIcon className="w-5 h-5 text-gray-600" />
          </div>
          <h1 className="text-base font-semibold text-gray-800">Терминал устройства</h1>
        </div>
        <div className="text-xs text-gray-500">
          Логи и ручная отправка команд (MQTT через бэкенд)
        </div>
      </header>

      <div className="flex-1 overflow-hidden flex">
        <div className="w-80 border-r border-gray-200 bg-white p-4 shrink-0">
          <p className="text-xs font-semibold text-gray-500 uppercase mb-3">Устройство</p>
          <select
            value={selectedId ?? ""}
            onChange={(e) => {
              setSelectedId(e.target.value || null);
              setLogs([]);
            }}
            className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-gray-50 disabled:opacity-50"
            disabled={devices.length === 0}
          >
            <option value="">— выберите устройство —</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} — {d.device_token.slice(0, 8)}…
              </option>
            ))}
          </select>
          {devices.length === 0 && (
            <p className="mt-3 text-xs text-gray-400">Нет устройств. Добавьте на странице «Устройства».</p>
          )}
        </div>

        <div className="flex-1 flex flex-col min-w-0">
          <div className="border-b border-gray-200 bg-gray-50 px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-medium text-gray-600">Лог устройства</span>
            <span className="text-[10px] text-gray-400">Обновление каждые 2 с</span>
          </div>
          <div className="flex-1 overflow-auto bg-[#0f172a] p-3 font-mono text-xs text-gray-300 space-y-1">
            {logs.length === 0 && (
              <div className="text-gray-500">Ожидание данных…</div>
            )}
            {logs.map((line, i) => (
              <div key={i} className="whitespace-pre break-all">
                {line.startsWith("[TX]") ? (
                  <span className="text-blue-400">{line}</span>
                ) : line.startsWith("[ERR]") ? (
                  <span className="text-red-400">{line}</span>
                ) : (
                  line
                )}
              </div>
            ))}
          </div>

          <div className="border-t border-gray-200 bg-white p-4">
            <p className="text-xs font-semibold text-gray-500 uppercase mb-3">Отправить команду</p>
            <div className="grid grid-cols-3 gap-2 mb-3">
              <input
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Пин (V1…)"
                className="col-span-2 px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
              <input
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="Значение"
                className="px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div className="flex gap-2 mb-3">
              <button
                onClick={send}
                disabled={sending || !selectedId}
                className="flex-1 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold disabled:opacity-60"
              >
                {sending ? "Отправка…" : <><Send className="w-4 h-4 mr-2" /> Команда</>}
              </button>
            </div>
            <div className="flex gap-2">
              <button onClick={() => quick(1)} className="flex-1 py-2 bg-green-600 text-white rounded text-sm">V1 = 1</button>
              <button onClick={() => quick(0)} className="flex-1 py-2 bg-red-600 text-white rounded text-sm">V1 = 0</button>
              <button onClick={() => quick(128)} className="flex-1 py-2 bg-amber-600 text-white rounded text-sm">V2 = 128</button>
            </div>
            <p className="mt-2 text-[10px] text-gray-400">
              Прошивка обрабатывает топик device/&lt;token&gt;/command с JSON
              &#123;&quot;pin&quot;:&quot;V1&quot;,&quot;value&quot;:255&#125;
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
