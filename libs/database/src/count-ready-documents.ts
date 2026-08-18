import { eq, and, count } from 'drizzle-orm';
import { documents } from './schema';
import type { DrizzleDb } from './database.module';

export async function countReadyDocuments(
  db: DrizzleDb,
  projectId: string,
): Promise<number> {
  const [result] = await Promise.all([
    db
      .select({ count: count() })
      .from(documents)
      .where(
        and(eq(documents.project_id, projectId), eq(documents.status, 'ready')),
      ),
  ]);
  return result[0]?.count ?? 0;
}
