import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The dev server proxies /api to the local Worker (`npm run dev` in ../backend).
// Same-origin requests mean the HttpOnly refresh cookie (SameSite=Strict) just works.
const API_TARGET = process.env.API_TARGET ?? "http://127.0.0.1:8787";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": { target: API_TARGET, changeOrigin: true },
    },
  },
});
