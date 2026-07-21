import { defineConfig } from "astro/config";
import vercel from "@astrojs/vercel";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  output: "server",
  adapter: vercel(),
  integrations: [],
  site: process.env.PUBLIC_SITE_URL ?? "https://ventho.com",
  vite: {
    plugins: [tailwindcss()],
  },
});
