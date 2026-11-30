// ============================================================
// Na Quadra — Config: Auth (JWT)
// ============================================================
import { registerAs } from '@nestjs/config';

const isProd = process.env.NODE_ENV === 'production';

function requireSecret(name: string, devFallback: string): string {
  const value = process.env[name];
  if (value) return value;
  if (isProd) {
    throw new Error(`Missing required environment variable ${name} in production`);
  }
  return devFallback;
}

export default registerAs('auth', () => ({
  jwtSecret: requireSecret('JWT_SECRET', 'nq-dev-jwt-secret-change-in-production'),
  jwtExpiration: process.env.JWT_EXPIRATION || '15m',
  refreshSecret: process.env.JWT_REFRESH_SECRET || (process.env.JWT_SECRET ? `${process.env.JWT_SECRET}:refresh` : requireSecret('JWT_REFRESH_SECRET', 'nq-dev-refresh-secret-change-in-production')),
  refreshExpiration: process.env.JWT_REFRESH_EXPIRATION || '7d',
}));
