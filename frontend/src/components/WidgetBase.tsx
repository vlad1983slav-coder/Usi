import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import type { Widget } from "../types";

/**
 * Базовая обёртка виджета для dnd-kit v6 (хуковая модель).
 * Делает виджет перетаскиваемым, позволяет выделять кликом
 * и позиционирует абсолютно на холсте.
 */
interface WidgetBaseProps {
  widget: Widget;
  selected: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}

export function WidgetBase({ widget, selected, onSelect, children }: WidgetBaseProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `widget-${widget.id}`,
    data: { widget },
  });

  const style: React.CSSProperties = {
    position: "absolute",
    left: widget.x,
    top: widget.y,
    width: widget.width,
    height: widget.height,
    zIndex: widget.z_index ?? 0,
    transform: CSS.Transform.toString(transform), // смещение во время перетаскивания
    opacity: isDragging ? 0.5 : 1,
    border: selected
      ? "2px solid #2563eb"
      : isDragging
      ? "2px dashed #3b82f6"
      : "2px solid transparent",
    borderRadius: "8px",
    background: "#ffffff",
    boxShadow: isDragging
      ? "0 10px 25px -5px rgba(0,0,0,0.15)"
      : "0 1px 3px rgba(0,0,0,0.1)",
    cursor: "move",
    touchAction: "none",
    boxSizing: "border-box",
    overflow: "hidden",
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={(e: React.MouseEvent) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {children}
    </div>
  );
}
