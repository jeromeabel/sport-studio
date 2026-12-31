/// <reference types="vitest/config" />
import { execSync } from "node:child_process";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { studioPlugin } from "./app/node/studio-plugin.ts";
import { buildStamp } from "./app/domain/version.ts";

// Racine absolue : `server.fs.deny` est comparé à des chemins absolus (picomatch), d'où une
// ancre à la racine plutôt que `**/data/**`, qui bloquerait aussi un `data/` de dépendance.
const root = fileURLToPath(new URL(".", import.meta.url)).replace(/[\\/]$/, "");

// Version affichée en bas de Données : commit court + date du build. Sert à voir d'un coup d'œil
// si le téléphone a bien pris la dernière version.
function appVersion(): string {
  let sha = process.env.GITHUB_SHA?.slice(0, 7) ?? "";
  if (!sha) {
    try {
      sha = execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
    } catch {
      sha = "dev";
    }
  }
  return `${sha} · ${new Date().toISOString().slice(0, 10)}`;
}

export default defineConfig(({ command }) => ({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion()),
    __APP_BUILD__: JSON.stringify(buildStamp(new Date())),
  },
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
      injectManifest: { globPatterns: ["**/*.{js,css,html,svg,png,webp,woff2}"] },
      manifest: {
        name: "Sport Studio",
        short_name: "Sport",
        lang: "fr",
        display: "standalone",
        start_url: "./",
        scope: "./",
        background_color: "#120f0c",
        theme_color: "#120f0c",
        // Image changée = nom changé : Chrome garde l'ancienne icône installée si l'adresse est la même.
        icons: [
          { src: "icone-citron-192.png", sizes: "192x192", type: "image/png" },
          { src: "icone-citron-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "icone-citron-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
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
