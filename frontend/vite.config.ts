import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import { defineConfig, loadEnv, Plugin } from 'vite';

function serveIncomingPdfsPlugin(): Plugin {
  return {
    name: 'serve-incoming-pdfs',
    configureServer(server) {
      server.middlewares.use('/pdf-serve', (req, res, next) => {
        const rawUrl = req.url || '';
        const cleanName = decodeURIComponent(rawUrl.split('?')[0].split('#')[0]).replace(/^\//, '');
        if (!cleanName) return next();

        const filenameOnly = path.basename(cleanName);
        const candidateDirs = [
          path.resolve(__dirname, '../watcher/incoming'),
          path.resolve(__dirname, 'watcher/incoming'),
          path.resolve(process.cwd(), '../watcher/incoming'),
          path.resolve(process.cwd(), 'watcher/incoming'),
          '/app/incoming',
          '/watcher/incoming',
          '/app/watcher/incoming',
        ];

        let targetPath: string | null = null;
        for (const dir of candidateDirs) {
          const fullPath = path.join(dir, filenameOnly);
          if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
            targetPath = fullPath;
            break;
          }
        }

        if (targetPath) {
          res.setHeader('Content-Type', 'application/pdf');
          res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(filenameOnly)}"`);
          fs.createReadStream(targetPath).pipe(res);
        } else {
          res.statusCode = 404;
          res.end(`PDF file "${filenameOnly}" not found in watcher/incoming/`);
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendUrl = env.BACKEND_URL || process.env.BACKEND_URL || 'http://localhost:8000';
  const backendWsUrl = env.BACKEND_WS_URL || process.env.BACKEND_WS_URL || 'ws://localhost:8000';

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
          target: backendUrl,
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api/, ''),
        },
        '/ws': {
          target: backendWsUrl,
          ws: true,
        },
      },
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
