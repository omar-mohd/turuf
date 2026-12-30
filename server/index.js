import { createApp } from './app.js';
import { createIce } from './ice.js';

const port = Number(process.env.PORT) || 3000;
const { http, close } = createApp({
  iceServers: createIce({ keyId: process.env.TURN_KEY_ID, keyToken: process.env.TURN_KEY_TOKEN }),
});
http.listen(port, () => console.log(`Turuf is running on http://localhost:${port}`));
process.on('SIGTERM', () => close().then(() => process.exit(0)));
