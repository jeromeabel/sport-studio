/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { studioPlugin } from "./app/node/studio-plugin.ts";

// Racine absolue : `server.fs.deny` est comparé à des chemins absolus (picomatch), d'où une
// ancre à la racine plutôt que `**/data/**`, qui bloquerait aussi un `data/` de dépendance.
const root = fileURLToPath(new URL(".", import.meta.url)).replace(/[\\/]$/, "");

export default defineConfig(({ command }) => ({
  base: command === "build" ? "/sport-studio/" : "/",
  plugins: [
    vue(),
    tailwindcss(),
    studioPlugin(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "app/web",
      filename: "sw.ts",
      registerType: "autoUpdate",
      injectManifest: { globPatterns: ["**/*.{js,css,html,svg,png,woff2}"] },
      manifest: {
        name: "Sport Studio",
        short_name: "Sport",
        lang: "fr",
        display: "standalone",
        start_url: "./",
        scope: "./",
        background_color: "#16181d",
        theme_color: "#16181d",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        share_target: {
          action: "./share-target",
          method: "POST",
          enctype: "multipart/form-data",
          params: {
            files: [
              {
                name: "bundle",
                accept: [
                  ".zip",
                  "application/zip",
                  "application/x-zip-compressed",
                  "application/octet-stream",
                ],
              },
            ],
          },
        },
      },
    }),
  ],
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
