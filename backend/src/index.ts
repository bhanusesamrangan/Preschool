import {createApp} from './app.js';
import {env} from './config/env.js';
import {seedIfEmpty} from './db/seed.js';

async function start() {
  await seedIfEmpty();
  const app = createApp();
  app.listen(env.port, () => {
    console.log(`Sanskar ERP backend running at http://localhost:${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start Sanskar ERP backend:', err);
  process.exit(1);
});
