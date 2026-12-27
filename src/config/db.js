import { attachDatabasePool } from '@vercel/functions';
import mongoose from 'mongoose';
import { config } from './env.js';

let connecting;

// Connects only once, however often it is called. After a failed try the next call tries again.
export function connectDb() {
  connecting ??= connect().catch((error) => {
    connecting = undefined;
    throw error;
  });
  return connecting;
}

async function connect() {
  await mongoose.connect(config.mongoUrl, {
    serverSelectionTimeoutMS: 8000,
    maxIdleTimeMS: 5000,
  });
  // Vercel pauses the API between visits. This closes unused connections before that happens.
  attachDatabasePool(mongoose.connection.getClient());
  console.log(`MongoDB connected: ${mongoose.connection.name}`);
}
