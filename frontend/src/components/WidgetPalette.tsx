import React from "react";
import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { Plus, SlidersHorizontal, Activity, Lightbulb } from "lucide-react";
import type { WidgetType, WidgetConfig } from "../types";

/**
 * Панель инструментов со списком доступных виджетов.
 * Каждый элемент — draggable (из палитры на холст).
 * Обработка сброса на холсте реализована в Canvas (DndContext onDragEnd).
 */
const WIDGETS: { type: WidgetType; label: string; Icon: React.ComponentType<{ className?: string }>; config: WidgetConfig }[] = [
  { type: "button", label: "Кнопка (1/0)", Icon: Plus, config: { pin: "V1", label: "Кнопка" } },
  { type: "slider", label: "Слайдер (0–255)", Icon: SlidersHorizontal, config: { pin: "V2", label: "Слайдер", min: 0, max: 255 } },
  { type: "chart", label: "График", Icon: Activity, config: { pin: "V3", label: "График", color: "#3b82f6" } },
  { type: "indicator", label: "Индикатор (LED)", Icon: Lightbulb, config: { pin: "V4", label: "Индикатор", color: "#22c55e" } },
];

function PaletteItem({ item }: { item: typeof WIDGETS[number] }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `palette-${item.type}`,
    data: { widgetType: item.type, defaultConfig: item.config },
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        opacity: isDragging ? 0.5 : 1,
      }}
      {...attributes}
      {...listeners}
      className="group flex items-center gap-3 px-3 py-2.5 rounded-lg border border-gray-200 bg-white cursor-grab active:cursor-grabbing hover:bg-gray-50 transition"
    >
      <div className="w-7 h-7 rounded bg-gray-100 flex items-center justify-center text-gray-600 group-hover:text-blue-600 transition">
        <item.Icon className="w-5 h-5" />
      </div>
      <span className="text-sm text-gray-700">{item.label}</span>
      <span className="ml-auto text-[10px] bg-gray-100 text-gray-500 px-1.5 rounded">
        перетащите на холст
      </span>
    </div>
  );
}

export function WidgetPalette() {
  return (
    <div className="w-full flex flex-col gap-1">
      <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 px-3">
        Библиотека виджетов
      </h2>
      {WIDGETS.map((item) => (
        <PaletteItem key={item.type} item={item} />
      ))}
    </div>
  );
}
