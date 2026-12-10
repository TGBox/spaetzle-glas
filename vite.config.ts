import { defineConfig, type Plugin } from "vite";

/** Unique per build; the running app compares it with the deployed version.json. */
const BUILD_ID = new Date().toISOString();

/** Writes dist/version.json so an open app can detect that a newer deployment exists. */
function emitVersionFile(): Plugin {
  return {
    name: "emit-version-file",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "version.json",
        source: JSON.stringify({ buildId: BUILD_ID }),
      });
    },
  };
}

export default defineConfig({
  base: "./",
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  plugins: [emitVersionFile()],
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
