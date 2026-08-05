import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
  Inject,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { apiKeys } from '@app/database/schema';

interface KeyRequest {
  headers: { 'x-api-key'?: string | string[] };
  organizationId?: string;
  projectId?: string;
}

@Injectable()
export class ApiKeyGuard {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<KeyRequest>();
    const key = req.headers['x-api-key'];
    if (!key) {
      throw new UnauthorizedException('Missing X-API-Key header');
    }
    const hash = createHash('sha256')
      .update(key as string)
      .digest('hex');
    const record = await this.db.query.apiKeys.findFirst({
      where: eq(apiKeys.key_hash, hash),
    });
    if (!record) {
      throw new UnauthorizedException('Invalid API key');
    }
    req.organizationId = record.organization_id;
    req.projectId = record.project_id;
    return true;
  }
}
