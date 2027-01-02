import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

function readJsonBody(req: IncomingMessage): Promise<{ imageDataUrl?: string }> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

/**
 * Mirrors Vercel's /api/remove-bg route during local Vite dev and preview
 * so configuring REMOVE_BG_API_KEY in .env.local works seamlessly locally.
 */
function localRemoveBgMiddleware(rootDir: string): Plugin {
  const attach = (middlewares: {
    use: (
      path: string,
      handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void
    ) => void;
  }) => {
    middlewares.use('/api/remove-bg', async (req, res) => {
      const env = loadEnv('development', rootDir, '');
      const apiKey = (env.REMOVE_BG_API_KEY || process.env.REMOVE_BG_API_KEY || '').trim();

      res.setHeader('Content-Type', 'application/json');

      if (req.method === 'GET') {
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, configured: Boolean(apiKey) }));
        return;
      }

      if (req.method !== 'POST') {
        res.statusCode = 405;
        res.end(JSON.stringify({ error: 'Method not allowed' }));
        return;
      }

      if (!apiKey) {
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: false, configured: false }));
        return;
      }

      try {
        const body = await readJsonBody(req);
        const imageDataUrl = body?.imageDataUrl;
        if (!imageDataUrl || !imageDataUrl.startsWith('data:image/')) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: 'Valid image data URL required.' }));
          return;
        }
        const base64 = imageDataUrl.split(',')[1];
        const form = new FormData();
        form.append('image_file_b64', base64);
        form.append('size', 'auto');
        form.append('format', 'png');

        const upstream = await fetch('https://api.remove.bg/v1.0/removebg', {
          method: 'POST',
          headers: { 'X-Api-Key': apiKey },
          body: form,
        });

        if (!upstream.ok) {
          const errText = await upstream.text();
          res.statusCode = 200;
          res.end(
            JSON.stringify({
              ok: false,
              configured: true,
              error: `Cloud background service error (${upstream.status}): ${errText.slice(0, 120)}`,
            })
          );
          return;
        }

        const outBase64 = Buffer.from(await upstream.arrayBuffer()).toString('base64');
        res.statusCode = 200;
        res.end(
          JSON.stringify({
            ok: true,
            configured: true,
            transparentDataUrl: `data:image/png;base64,${outBase64}`,
          })
        );
      } catch (err) {
        res.statusCode = 500;
        res.end(
          JSON.stringify({
            ok: false,
            error: err instanceof Error ? err.message : 'Local API error',
          })
        );
      }
    });
  };

  return {
    name: 'local-remove-bg-api',
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), localRemoveBgMiddleware(__dirname)],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      'onnxruntime-web/webgpu': path.resolve(__dirname, 'node_modules/onnxruntime-web/dist/ort.webgpu.min.js'),
      'onnxruntime-web': path.resolve(__dirname, 'node_modules/onnxruntime-web/dist/ort.min.js'),
    },
  },
  optimizeDeps: {
    exclude: ['@imgly/background-removal'],
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
    modulePreload: {
      resolveDependencies: (_filename, deps) =>
        deps.filter((dep) => !dep.includes('three-vendor')),
    },
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'three-vendor': ['three', '@react-three/fiber', '@react-three/drei'],
          'motion-vendor': ['framer-motion'],
          'supabase-vendor': ['@supabase/supabase-js'],
        },
      },
    },
  },
  server: {
    port: 5173,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    },
  },
});
