import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// В продакшене (Docker) приложение раздаётся Nginx на порту 80,
// который проксирует /api на бэкенд.
// При локальной разработке (npm run dev) Vite сам проксирует /api на http://localhost:8000.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
    },
  },
});
