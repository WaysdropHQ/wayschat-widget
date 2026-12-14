import { defineConfig } from "tsup";

const shared = {
  entry: ["src/index.ts"],
  sourcemap: true,
  external: ["react", "react-dom"],
};

export default defineConfig([
  {
    ...shared,
    format: ["esm"],
    dts: true,
    clean: true,
    // The panel's contents are a lazy chunk (see ChatShell): the bubble loads
    // without them and a bundler fetches them when the chat is first opened.
    splitting: true,
  },
  {
    ...shared,
    format: ["cjs"],
    dts: true,
    // CommonJS has no chunks: the lazy parts are bundled into the one file.
    splitting: false,
  },
]);
