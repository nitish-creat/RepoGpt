import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformWithOxc } from "vite";
import { defineConfig } from "vitest/config";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function jsAsJsxPlugin() {
  return {
    name: "treat-js-as-jsx",
    enforce: "pre",
    async transform(code, id) {
      if (!id.endsWith(".js") || id.includes("node_modules")) return null;
      return transformWithOxc(code, id, {
        lang: "jsx",
        jsx: { runtime: "automatic" },
      });
    },
  };
}

export default defineConfig({
  plugins: [jsAsJsxPlugin()],
  resolve: {
    alias: {
      "@": __dirname,
    },
  },
});
