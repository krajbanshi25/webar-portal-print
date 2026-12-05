import { defineConfig } from "vite";
import basicSsl from "@vitejs/plugin-basic-ssl";

// The camera only works on https (or localhost). basic-ssl gives the dev
// server a self-signed certificate so a phone on the same Wi-Fi can open it.
// PLAIN_HTTP=1 turns that off for desktop-only work on localhost.
export default defineConfig(({ command }) => ({
  plugins: command === "serve" && !process.env.PLAIN_HTTP ? [basicSsl()] : [],
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 2600, // the MindAR controller bundles tfjs and is ~2.2 MB on its own
  },
}));
