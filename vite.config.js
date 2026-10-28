import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "web-dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: "index.html",
        example: "menu-preview.html"
      }
    }
  }
});
