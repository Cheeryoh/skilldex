import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { checkPublicLibrary } from "./check-library";

export default defineConfig({
  root: fileURLToPath(new URL("./", import.meta.url)),
  base: "./",
  plugins: [{
    name: "check-skilldex-library",
    buildStart() {
      const { skills, behaviors, topics } = checkPublicLibrary();
      console.info(`SkillDex library validated (${skills} skills, ${behaviors} behaviors, ${topics} topics).`);
    },
  }],
  resolve: {
    alias: {
      "next/link": fileURLToPath(new URL("./link.tsx", import.meta.url)),
      "@": fileURLToPath(new URL("../src", import.meta.url)),
    },
  },
  build: {
    outDir: fileURLToPath(new URL("../dist-demo", import.meta.url)),
    emptyOutDir: true,
  },
});
