import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createDaymarkApi } from './server/app';

dotenv.config();

const PORT = Number(process.env.PORT ?? 3000);
const HOST = '0.0.0.0';

async function start() {
  const app = express();
  app.disable('x-powered-by');

  const { router } = createDaymarkApi();
  app.use('/api', router);

  const distPath = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (isProd) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`DAYMARK server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start DAYMARK server:', err);
  process.exit(1);
});
