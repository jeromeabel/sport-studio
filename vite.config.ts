/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";

// Racine absolue : `server.fs.deny` est comparé à des chemins absolus (picomatch), d'où une
// ancre à la racine plutôt que `**/data/**`, qui bloquerait aussi un `data/` de dépendance.
const root = fileURLToPath(new URL(".", import.meta.url)).replace(/[\\/]$/, "");

export default defineConfig(({ command }) => ({
  base: command === "build" ? "/sport-studio/" : "/",
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./app/web", import.meta.url)) },
  },
  server: {
    host: "127.0.0.1",
    fs: {
      // Valeurs par défaut de Vite reprises : `deny` remplace la liste, il ne l'étend pas.
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", `${root}/data/**`],
    },
  },
  test: { include: ["app/**/*.test.ts"] },
}));
