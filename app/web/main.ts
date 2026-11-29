import { createApp } from "vue";
import { createPinia } from "pinia";
import { createWebHashHistory } from "vue-router";
import App from "./App.vue";
import { makeRouter, studioReady } from "./router";
import { registerSW } from "virtual:pwa-register";
import "@fontsource-variable/fraunces";
import "./style.css";

const router = makeRouter(createWebHashHistory());
// Dev : les routes du studio sont ajoutées avant la première navigation (lien direct #/studio/…).
await studioReady;
createApp(App).use(createPinia()).use(router).mount("#app");

registerSW({ immediate: true });
