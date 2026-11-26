import { createApp } from "vue";
import { createPinia } from "pinia";
import { createWebHashHistory } from "vue-router";
import App from "./App.vue";
import { makeRouter } from "./router";
import { registerSW } from "virtual:pwa-register";
import "./style.css";

createApp(App).use(createPinia()).use(makeRouter(createWebHashHistory())).mount("#app");

registerSW({ immediate: true });
