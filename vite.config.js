import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'

const __dirname = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  build: {
    lib: {
      entry: {
        'jotai-machine': resolve(__dirname, 'src/index.ts'),
      },
      name: 'jotai-machine',
      formats: ['es', 'cjs'],
      fileName: (format, entryName) =>
        format === 'es' ? `${entryName}.js` : `${entryName}.cjs`,
    },
    rollupOptions: {
      // Jotai is a peer dependency; never bundle it into the library.
      external: ['react', 'jotai', 'jotai/vanilla'],
    },
  },
  plugins: [
    dts({
      tsconfigPath: './tsconfig.json',
      exclude: ['src/**/*.test.ts'],
      rollupTypes: true,
    }),
  ],
})
