// All settings come from server/.env. See .env.example for what each one does.
const { env } = process;

export const isProduction = env.NODE_ENV === 'production';

export const config = {
  port: Number(env.PORT) || 5000,
  mongoUrl: env.MONGO_URL || 'mongodb://127.0.0.1:27017/zenvy-fashion',
  clientUrl: (env.CLIENT_URL || 'http://localhost:3000').replace(/\/$/, ''),
  jwtSecret: env.JWT_SECRET,
  revalidateSecret: env.REVALIDATE_SECRET,
  proxyHops: Number(env.PROXY_HOPS) || 1,
  razorpay: {
    keyId: env.RAZORPAY_KEY_ID,
    keySecret: env.RAZORPAY_KEY_SECRET,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
  },
  smtp: {
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT) || 587,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.EMAIL_FROM || 'Zenvy Fashion <no-reply@example.com>',
  },
  admin: { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD },
};

if (!config.jwtSecret) {
  throw new Error('JWT_SECRET is missing. Copy server/.env.example to server/.env and fill it in.');
}
