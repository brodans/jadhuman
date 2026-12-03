import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    hmr: false
  },
  build: {
    chunkSizeWarningLimit: 12000, // data_pegawai ~10MB adalah static data file — suppress false alarm
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            // Leaflet hanya dipakai halaman Struktur Organisasi — jangan
            // dibebankan ke bundle awal.
            if (id.includes('leaflet')) return 'vendor-leaflet';
            return 'vendor';
          }
        }
      }
    }
  }
});
