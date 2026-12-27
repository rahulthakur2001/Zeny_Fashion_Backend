import { ZodError } from 'zod';

// Throw this anywhere in a controller: throw new HttpError(404, 'Product not found');
export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export function notFound(req, res) {
  res.status(404).json({ message: `Nothing here: ${req.method} ${req.path}` });
}

// Turns every kind of error into { message } with the right status code.
// Express knows this is the error handler because it takes four arguments.
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof ZodError) {
    const fields = {};
    for (const issue of err.issues) fields[issue.path.join('.')] ??= issue.message;
    return res.status(400).json({ message: err.issues[0].message, fields });
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern ?? {})[0] ?? 'value';
    return res.status(409).json({ message: `This ${field} is already in use.` });
  }
  if (err.name === 'CastError') return res.status(404).json({ message: 'Not found.' });
  if (err.name === 'ValidationError') return res.status(400).json({ message: err.message });
  if (err.name === 'MulterError') {
    const message =
      err.code === 'LIMIT_FILE_SIZE' ? 'Each picture must be under 8 MB.' : err.message;
    return res.status(400).json({ message });
  }

  // HttpError and errors from Express itself (bad JSON, body too large) carry their own status.
  if (err.status && err.status < 500) {
    return res.status(err.status).json({ message: err.message, ...err.extra });
  }

  console.error(err);
  return res.status(err.status ?? 500).json({
    message: err.status ? err.message : 'Something went wrong on our side. Please try again.',
  });
}
