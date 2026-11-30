import React from "react";
import { Command, Trash2, Palette } from "lucide-react";
import type { Widget, WidgetConfig } from "../types";

/**
 * Панель свойств выбранного виджета: редактирует pin/label/min/max/color
 * и debounce-сохраняет всю конфигурацию на бэкенд через 콜бэк onSaveAll.
 */
interface PropertiesPanelProps {
  widget: Widget | null;
  onUpdate: (widget: Widget) => void;
  onDelete: (id: string) => void;
  onSaveAll: (widgets: Widget[]) => void;
  allWidgets: Widget[];
}

function debounceFn(fn: (...args: any[]) => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return (...args: any[]) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

export function PropertiesPanel({
  widget,
  onUpdate,
  onDelete,
  onSaveAll,
  allWidgets,
}: PropertiesPanelProps) {
  const [local, setLocal] = React.useState<WidgetConfig>(widget?.config ?? {});
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (widget) setLocal(widget.config);
  }, [widget]);

  const saveDebounced = debounceFn((w: Widget) => {
    setSaving(true);
    try {
      onSaveAll(allWidgets.map((x) => (x.id === w.id ? w : x)));
    } finally {
      setSaving(false);
    }
  }, 600);

  const handleChange = (key: keyof WidgetConfig, value: string | number) => {
    const next = { ...local, [key]: value };
    setLocal(next);
    if (widget) onUpdate({ ...widget, config: next });
  };

  if (!widget) {
    return (
      <div className="p-4 space-y-2">
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-50 text-blue-700 border border-blue-100">
          <Palette className="w-4 h-4" />
          <span className="text-sm font-medium">Виджет не выбран</span>
        </div>
        <p className="text-xs text-gray-500">
          Выберите виджет на холсте, чтобы настроить пин, цвета и подпись.
        </p>
      </div>
    );
  }

  const pinOptions = ["V1", "V2", "V3", "V4", "V5", "LED_BUILTIN"];

  return (
    <div className="p-4 space-y-4 h-full flex flex-col shrink-0">
      <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-gray-100 border border-gray-200">
        <div className="flex items-center gap-2">
          <Command className="w-4 h-4 text-gray-600" />
          <span className="text-sm font-medium">{widget.type}</span>
        </div>
        <button
          onClick={() => onDelete(widget.id)}
          className="text-xs text-red-500 hover:text-red-700"
          title="Удалить виджет"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>

      <div className="space-y-3">
        <label className="text-xs font-semibold text-gray-600 uppercase">Подпись</label>
        <input
          value={local.label ?? ""}
          onChange={(e) => handleChange("label", e.target.value)}
          className="w-full px-2 py-1.5 text-sm border rounded bg-white focus:ring-2 focus:ring-blue-500 outline-none"
        />

        <label className="text-xs font-semibold text-gray-600 uppercase">Пин / виртуальный пин</label>
        <select
          value={local.pin ?? ""}
          onChange={(e) => handleChange("pin", e.target.value)}
          className="w-full px-2 py-1.5 text-sm border rounded bg-white focus:ring-2 focus:ring-blue-500 outline-none"
        >
          <option value="">(без привязки)</option>
          {pinOptions.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>

        {widget.type === "slider" && (
          <>
            <label className="text-xs font-semibold text-gray-600 uppercase">Минимум</label>
            <input
              type="number"
              value={local.min ?? ""}
              onChange={(e) => handleChange("min", Number(e.target.value) || 0)}
              className="w-full px-2 py-1.5 text-sm border rounded bg-white focus:ring-2 focus:ring-blue-500 outline-none"
            />
            <label className="text-xs font-semibold text-gray-600 uppercase">Максимум</label>
            <input
              type="number"
              value={local.max ?? ""}
              onChange={(e) => handleChange("max", Number(e.target.value) || 255)}
              className="w-full px-2 py-1.5 text-sm border rounded bg-white focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </>
        )}

        {widget.type !== "slider" && (
          <>
            <label className="text-xs font-semibold text-gray-600 uppercase">Цвет</label>
            <input
              type="color"
              value={local.color ?? "#3b82f6"}
              onChange={(e) => handleChange("color", e.target.value)}
              className="w-full h-9 border-0 bg-transparent cursor-pointer"
            />
          </>
        )}
      </div>

      <div className="mt-auto pt-4 border-t border-gray-200">
        <button
          onClick={() => saveDebounced(widget)}
          disabled={saving}
          className="w-full py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold disabled:opacity-60 flex items-center justify-center gap-2"
        >
          {saving ? "Сохранение…" : "Сохранить конфигурацию"}
        </button>
        <p className="text-[10px] text-gray-400 text-center mt-2">
          Сохранение через 0.6 с после последнего изменения
        </p>
      </div>
    </div>
  );
}
