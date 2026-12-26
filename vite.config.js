import { defineConfig } from 'vite';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const PUB = resolve(__dirname, 'public'), MODELS = resolve(PUB, 'models'), SCENE = resolve(PUB, 'scene.json');
const GLB = /^[a-z0-9-]+\.glb$/;
const MAX = 100 * 1024 * 1024; // GitHub refuses single files above 100 MB

// While `npm run dev` runs, the editor at /blokhadm saves straight into public/. None of this exists on the live site.
function editor() {
  const body = (req) => new Promise((ok, no) => {
    const parts = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > MAX) { no(new Error('That file is over 100 MB.')); req.destroy(); } else parts.push(c); });
    req.on('end', () => ok(Buffer.concat(parts))); req.on('error', no);
  });
  return {
    name: 'blokh-editor', apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, 'http://x'), path = url.pathname;
        const send = (code, data) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(data)); };
        try {
          if (path === '/blokhadm') { res.statusCode = 302; res.setHeader('location', '/blokhadm/'); return res.end(); }
          // read these from disk each time, so a model shows on the site the moment it is saved
          const m = path.match(/^\/models\/(.+)$/);
          if (m && GLB.test(m[1])) {
            const f = resolve(MODELS, m[1]), s = await stat(f).catch(() => null);
            if (!s) return send(404, { error: 'No such model' });
            res.setHeader('content-type', 'model/gltf-binary'); res.setHeader('content-length', s.size); res.setHeader('cache-control', 'no-cache');
            return createReadStream(f).pipe(res);
          }
          if (!path.startsWith('/__editor/')) return next();
          // only this computer may write, and only from the editor page itself
          const ip = req.socket.remoteAddress || '';
          if (!/^(::1|127\.|::ffff:127\.)/.test(ip)) return send(403, { error: 'Saving only works through http://localhost:5173/blokhadm on this computer.' });
          if (req.method !== 'POST' || req.headers['x-blokh-editor'] !== '1') return send(403, { error: 'Not allowed' });
          if (path === '/__editor/model') {
            const name = url.searchParams.get('name') || '';
            if (!GLB.test(name)) return send(400, { error: 'Bad file name' });
            const data = await body(req);
            if (data.toString('latin1', 0, 4) !== 'glTF') return send(400, { error: 'That is not a .glb file' });
            await mkdir(MODELS, { recursive: true }); await writeFile(resolve(MODELS, name), data);
            return send(200, { ok: true });
          }
          if (path === '/__editor/scene') {
            const scene = JSON.parse((await body(req)).toString('utf8'));
            if (!Array.isArray(scene.models) || !scene.models.every((p) => GLB.test(p.file))) return send(400, { error: 'Bad scene' });
            const old = JSON.parse(await readFile(SCENE, 'utf8').catch(() => '{"models":[]}'));
            await writeFile(SCENE, JSON.stringify(scene, null, 2) + '\n');
            // files the previous scene used and this one does not
            const keep = new Set(scene.models.map((p) => p.file));
            for (const p of old.models) if (GLB.test(p.file) && !keep.has(p.file)) await rm(resolve(MODELS, p.file), { force: true });
            return send(200, { ok: true });
          }
          return send(404, { error: 'Unknown' });
        } catch (e) { if (!res.headersSent) send(500, { error: e.message }); }
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [editor()],
  server: { port: 5173 },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: { main: resolve(__dirname, 'index.html'), blokhadm: resolve(__dirname, 'blokhadm/index.html') } },
  },
});
