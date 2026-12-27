import { config } from '../config/env.js';

// The Next.js site keeps catalogue pages in a cache so they open fast.
// Call this after products, stock or settings change, so visitors see it straight away.
// The admin panel waits for it: once it says "saved", the shop shows the change. Orders do not wait.
export async function refreshStorefront() {
  if (!config.revalidateSecret) return;
  try {
    await fetch(`${config.clientUrl}/revalidate`, {
      method: 'POST',
      headers: { 'x-revalidate-secret': config.revalidateSecret },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    console.warn('The website did not answer, so it may show old pages for up to 10 minutes.');
    console.warn('If it is not running yet, there is nothing to do.');
  }
}
