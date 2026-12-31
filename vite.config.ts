import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Sajikan berkas pendamping pdf.js (dekoder gambar hasil scan dan font standar) di /pdfjs/. */
function pdfjsAssets(): Plugin {
  const root = 'node_modules/pdfjs-dist';
  const files = ['wasm', 'standard_fonts'].flatMap(dir => readdirSync(`${root}/${dir}`).map(name => `${dir}/${name}`));
  return {
    name: 'pdfjs-assets',
    generateBundle() {
      for (const file of files) this.emitFile({ type: 'asset', fileName: `pdfjs/${file}`, source: readFileSync(`${root}/${file}`) });
    },
    configureServer(server) {
      server.middlewares.use('/pdfjs/', (req, res, next) => {
        const file = (req.url || '').split('?')[0].replace(/^\//, '');
        if (!files.includes(file)) return next();
        res.setHeader('Content-Type', file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
        res.end(readFileSync(`${root}/${file}`));
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), pdfjsAssets()],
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
            // Penampil PDF dan Word hanya diunduh saat lampiran dibuka.
            if (id.includes('pdfjs-dist')) return 'vendor-pdf';
            if (/node_modules\/(docx-preview|jszip)\//.test(id)) return 'vendor-docx';
            // Pembuat Excel dan QR hanya diunduh saat ekspor, impor, atau cetak.
            if (/node_modules\/(exceljs|qrcode)\//.test(id)) return 'vendor-excel';
            return 'vendor';
          }
        }
      }
    }
  }
});
