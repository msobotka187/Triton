import basicSsl from '@vitejs/plugin-basic-ssl';
import { createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { defineConfig, type Plugin } from 'vite';

/** Lets the Record button save into `recordings/`, also from a tablet. Development server only. */
const recordings: Plugin = {
  name: 'recordings',
  apply: 'serve',
  configureServer({ config, middlewares }) {
    middlewares.use('/recordings', async (request, response, next) => {
      if (request.method !== 'POST') return next();
      const reply = (status: number) => {
        response.statusCode = status;
        response.end();
      };
      const file = request.url!.slice(1);
      const { origin } = request.headers;
      const host = request.headers.host ?? request.headers[':authority']; // the latter over HTTPS
      const ours = origin !== undefined && new URL(origin).host === host; // not from another website
      if (!ours || !/^[\w-]+\.wav$/.test(file)) return reply(403);
      if (!(Number(request.headers['content-length']) < 100e6)) return reply(413);
      const folder = join(config.root, 'recordings');
      const path = join(folder, file);
      try {
        await mkdir(folder, { recursive: true });
        await pipeline(request, createWriteStream(path, { flags: 'wx' })); // never replaces one
        reply(201);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') await rm(path, { force: true });
        reply(500);
      }
    });
  },
};

// Browsers allow the microphone only on localhost or over HTTPS, so listening
// on a tablet needs `npm run dev:https`. Its certificate is self-signed.
export default defineConfig(({ mode }) => ({
  plugins: [recordings, ...(mode === 'https' ? [basicSsl()] : [])],
  // Draws in a thread of its own, see src/engraver.ts. It comes ready-made and large, so leave it as it is.
  optimizeDeps: { exclude: ['verovio'] },
  worker: { format: 'es' as const },
  server: { watch: { ignored: ['**/recordings/**', '**/notes/**'] } },
}));
