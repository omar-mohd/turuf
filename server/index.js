import { createApp } from './app.js';

const port = Number(process.env.PORT) || 3000;
const { http, close } = createApp();
http.listen(port, () => console.log(`Turuf is running on http://localhost:${port}`));
process.on('SIGTERM', () => close().then(() => process.exit(0)));
