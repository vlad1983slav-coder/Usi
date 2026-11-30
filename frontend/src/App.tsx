import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Devices from "./pages/Devices";
import Dashboard from "./pages/Dashboard";
import Terminal from "./pages/Terminal";

/**
 * Маршрутизация приложения.
 * Публичные: /login, /register.
 * Защищённые (JWT): /devices, /dashboard/:deviceId, /terminal.
 */

/** Базовый layout для защищённых страниц */
function MainLayout({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex h-screen overflow-hidden">
      {children}
    </div>
  );
}

/** Защита роутов: редирект на логин, если нет сессии */
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex h-screen items-center justify-center">Загрузка…</div>;
  return user ? <>{children}</> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route
          element={
            <ProtectedRoute>
              <MainLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/devices" replace />} />
          <Route path="devices" element={<Devices />} />
          <Route path="dashboard/:deviceId" element={<Dashboard />} />
          <Route path="terminal" element={<Terminal />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
