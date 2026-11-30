import React from "react";
import { DndContext, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { PointerSensor } from "@dnd-kit/core";
import type { Widget, WidgetType, WidgetConfig } from "../types";
import { WidgetBase } from "./WidgetBase";
import { WidgetButton } from "./WidgetButton";
import { WidgetSlider } from "./WidgetSlider";
import { WidgetChart } from "./WidgetChart";
import { WidgetIndicator } from "./WidgetIndicator";

/** Шаг привязки к сетке холста (px) */
const GRID = 20;

interface CanvasProps {
  deviceId: string;
  widgets: Widget[];
  selectedId: string | null;
  onWidgetSelect: (id: string) => void;
  onWidgetsChange: (widgets: Widget[]) => void;
  online: boolean;
  /** widgetId -> последнее значение телеметрии (для индикатора/слайдера) */
  latestTelemetry: Record<string, string>;
  /** widgetId -> история точек графика [{ timestamp, value }] */
  history: Record<string, { timestamp: string; value: number }[]>;
  onCommand: (pin: string, value: number) => void;
}

/** Рендер одного виджета по его типу */
function WidgetView({
  widget,
  latestTelemetry,
  history,
  online,
  onCommand,
}: {
  widget: Widget;
  latestTelemetry: Record<string, string>;
  history: Record<string, { timestamp: string; value: number }[]>;
  online: boolean;
  onCommand: (pin: string, value: number) => void;
}) {
  switch (widget.type) {
    case "button":
      return <WidgetButton widget={widget} online={online} onCommand={onCommand} />;
    case "slider":
      return <WidgetSlider widget={widget} online={online} onCommand={onCommand} />;
    case "chart":
      return <WidgetChart widget={widget} data={history[widget.id] ?? []} />;
    case "indicator":
      return <WidgetIndicator widget={widget} latestValue={latestTelemetry[widget.id] ?? null} />;
    default:
      return <div className="p-2 text-xs text-gray-400">Неизвестный тип виджета</div>;
  }
}

export function Canvas({
  deviceId,
  widgets,
  selectedId,
  onWidgetSelect,
  onWidgetsChange,
  online,
  latestTelemetry,
  history,
  onCommand,
}: CanvasProps) {
  const sensors = useSensors(useSensor(PointerSensor));
  const canvasRef = React.useRef<HTMLDivElement>(null);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const activeId = active.id as string;
    const activeData = (active.data.current as {
      widgetType?: WidgetType;
      defaultConfig?: WidgetConfig;
    }) ?? {};

    // -------- Перетаскивание с палитры -> добавляем виджет на холст --------
    if (activeData.widgetType) {
      // Сбрасывать можно только на зону холста
      if (!over || over.id !== "canvas") return;
      const rect = canvasRef.current?.getBoundingClientRect();
      // Размещаем новый виджет в центре видимой области холста
      const x = rect ? Math.round((rect.left + rect.width / 2) / GRID) * GRID - 75 : 100;
      const y = rect ? Math.round((rect.top + rect.height / 2) / GRID) * GRID - 55 : 100;
      const isChart = activeData.widgetType === "chart";
      const newWidget: Widget = {
        id: crypto.randomUUID(),
        device_id: deviceId,
        type: activeData.widgetType,
        config: { ...activeData.defaultConfig },
        x: Math.max(0, x),
        y: Math.max(0, y),
        width: isChart ? 320 : 150,
        height: isChart ? 200 : 110,
        z_index: widgets.length,
      };
      onWidgetsChange([...widgets, newWidget]);
      return;
    }

    // -------- Перемещение уже существующего виджета по холсту --------
    const widget = widgets.find((w) => `widget-${w.id}` === activeId);
    if (!widget || !over) return;
    const dx = Math.round(event.delta.x / GRID) * GRID;
    const dy = Math.round(event.delta.y / GRID) * GRID;
    onWidgetsChange(
      widgets.map((w) =>
        w.id === widget.id ? { ...w, x: w.x + dx, y: w.y + dy } : w
      )
    );
  };

  return (
    <div className="relative flex flex-col h-full bg-white rounded-xl shadow border border-gray-200 overflow-hidden flex-[1_1_auto] min-h-0">
      <div className="px-4 py-2 border-b border-gray-100 flex items-center justify-between bg-gray-50 shrink-0">
        <span className="text-sm font-semibold text-gray-700">Редактор дашборда</span>
        <span className="text-xs text-gray-500">Сетка {GRID} px · тащите виджет с панели слева</span>
      </div>

      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <div
          ref={canvasRef}
          id="canvas"
          className="flex-1 canvas-grid p-6 overflow-auto relative min-h-[400px]"
        >
          {widgets.map((widget) => (
            <WidgetBase
              key={widget.id}
              widget={widget}
              selected={widget.id === selectedId}
              onSelect={() => onWidgetSelect(widget.id)}
            >
              <div className="h-full w-full flex flex-col">
                <WidgetView
                  widget={widget}
                  latestTelemetry={latestTelemetry}
                  history={history}
                  online={online}
                  onCommand={onCommand}
                />
              </div>
            </WidgetBase>
          ))}
        </div>
      </DndContext>
    </div>
  );
}
