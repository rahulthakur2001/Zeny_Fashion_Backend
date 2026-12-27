import { app } from './app.js';
import { connectDb } from './config/db.js';
import { config } from './config/env.js';

await connectDb();
const server = app.listen(config.port, () => {
  console.log(`Zenvy API is running on http://localhost:${config.port}`);
});

// The website keeps its connections open and uses them again. Node closes a quiet connection after
// 5 seconds, sometimes at the very moment the website sends something. A long wait avoids that.
server.keepAliveTimeout = 75_000;
