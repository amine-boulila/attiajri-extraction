import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import { defineConfig, Plugin } from 'vite';

function serveIncomingPdfsPlugin(): Plugin {
  return {
    name: 'serve-incoming-pdfs',
    configureServer(server) {
      server.middlewares.use('/pdf-serve', (req, res, next) => {
        const rawUrl = req.url || '';
        const cleanName = decodeURIComponent(rawUrl.split('?')[0].split('#')[0]).replace(/^\//, '');
        if (!cleanName) return next();

        const incomingDir = path.resolve(__dirname, '../watcher/incoming');
        const filenameOnly = path.basename(cleanName);
        let filePath = path.join(incomingDir, cleanName);

        if (!fs.existsSync(filePath)) {
          filePath = path.join(incomingDir, filenameOnly);
        }

        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          res.setHeader('Content-Type', 'application/pdf');
          res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(filenameOnly)}"`);
          fs.createReadStream(filePath).pipe(res);
        } else {
          res.statusCode = 404;
          res.end('PDF file not found in watcher/incoming/');
        }
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), serveIncomingPdfsPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      port: 5173,
      host: 'localhost',
      proxy: {
        '/api': {
          target: process.env.BACKEND_URL || 'http://backend:8001',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api/, ''),
        },
        '/ws': {
          target: process.env.BACKEND_WS_URL || 'ws://backend:8001',
          ws: true,
        },
      },
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
