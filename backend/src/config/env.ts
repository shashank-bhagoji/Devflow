const isProduction = process.env.NODE_ENV === 'production';

const requireSecret = (name: string, devFallback: string): string => {
  const val = process.env[name];
  if (val && val.trim().length > 0) {
    return val;
  }
  if (isProduction) {
    throw new Error(`[Security Fatal] Missing required production environment variable: ${name}`);
  }
  return devFallback;
};

export const getJwtSecret = (): string =>
  requireSecret('JWT_SECRET', 'devflow-local-dev-access-secret');

export const getJwtRefreshSecret = (): string =>
  requireSecret('JWT_REFRESH_SECRET', 'devflow-local-dev-refresh-secret');

export const validateStartupEnv = (): void => {
  getJwtSecret();
  getJwtRefreshSecret();
};
