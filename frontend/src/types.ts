/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Общие типы приложения.
 * Соответствуют схемों в backend/app/schemas.
 */

export type WidgetType = "button" | "slider" | "chart" | "indicator";

export interface WidgetConfig {
  pin?: string;          // пин / виртуальный пин (V1, V2 и т.п.)
  label?: string;        // подпись виджта
  min?: number;          // минимум (слайдер)
  max?: number;          // максимум (слайдер)
  color?: string;        // цвет (индикатор, график)
  step?: number;         // шаг слайдера
}

export interface Widget {
  id: string;
  device_id: string;
  type: WidgetType;
  config: WidgetConfig;
  x: number;             // позиция на холсте (px)
  y: number;             // позиция на холсте (px)
  width: number;
  height: number;
  z_index?: number;
}

export interface Device {
  id: string;
  name: string;
  device_token: string;
  online: boolean;
  last_seen?: string | null;
  firmware_version?: string | null;
  widgets?: Widget[];
}

export interface Telemetry {
  id: string;
  device_id: string;
  widget_id?: string | null;
  value: string;
  timestamp: string;
}

export interface UserOut {
  id: string;
  email: string;
}

export interface Command {
  pin: string;
  value: number | boolean;
}
