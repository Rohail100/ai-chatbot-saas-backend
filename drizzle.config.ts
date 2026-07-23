import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './libs/database/src/schema/*',
  out: './libs/database/migrations',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
