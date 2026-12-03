import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  // Universal library: no Node built-in assumptions, and keep the
  // package-type extensions (`index.js` for ESM, `index.cjs` for CJS).
  platform: 'neutral',
  fixedExtension: false,
  target: 'es2020',
  dts: true,
  publint: true,
  attw: {
    profile: 'node16',
    level: 'error',
  },
  deps: {
    // Jotai is a peer dependency; never bundle it into the library.
    neverBundle: ['react', 'jotai', 'jotai/vanilla'],
  },
})
