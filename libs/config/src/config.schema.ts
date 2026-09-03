export type ConfigValidationFn = (
  config: Record<string, unknown>,
) => Record<string, string>;

export function apiConfigValidationSchema(
  config: Record<string, unknown>,
): Record<string, string> {
  const required = [
    'DATABASE_URL',
    'REDIS_URL',
    'OPENROUTER_API_KEY',
    'STORAGE_ENDPOINT',
    'STORAGE_ACCESS_KEY_ID',
    'STORAGE_SECRET_ACCESS_KEY',
    'STORAGE_BUCKET_NAME',
    'JWT_SECRET',
  ] as const;

  const missing: string[] = [];
  for (const key of required) {
    if (!config[key]) {
      missing.push(key);
    }
  }

  if (missing.length > 0) {
    throw new Error(`Missing required env vars: ${missing.join(', ')}`);
  }

  return config as Record<string, string>;
}

export function workerConfigValidationSchema(
  config: Record<string, unknown>,
): Record<string, string> {
  const required = [
    'DATABASE_URL',
    'REDIS_URL',
    'STORAGE_ENDPOINT',
    'STORAGE_ACCESS_KEY_ID',
    'STORAGE_SECRET_ACCESS_KEY',
    'STORAGE_BUCKET_NAME',
  ] as const;

  const missing: string[] = [];
  for (const key of required) {
    if (!config[key]) {
      missing.push(key);
    }
  }

  if (missing.length > 0) {
    throw new Error(`Missing required env vars: ${missing.join(', ')}`);
  }

  return config as Record<string, string>;
}

export const configValidationSchema = apiConfigValidationSchema;
