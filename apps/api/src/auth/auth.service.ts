import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
  Inject,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sign } from 'jsonwebtoken';
import { randomBytes } from 'node:crypto';
import { createHash } from 'node:crypto';
import { eq, and, sql } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { users } from '@app/database/schema';
import { organizations } from '@app/database/schema';
import { organizationUsers } from '@app/database/schema';
import { apiKeys } from '@app/database/schema';
import { projects } from '@app/database/schema';
import { CryptoService } from '@app/common';
import { OrganizationsService } from '../organizations/organizations.service';
import type { RegisterDto } from './dto/register.dto';
import type { LoginDto } from './dto/login.dto';
import type { CreateApiKeyDto } from './dto/create-api-key.dto';

@Injectable()
export class AuthService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly crypto: CryptoService,
    private readonly config: ConfigService,
    private readonly orgs: OrganizationsService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.db.query.users.findFirst({
      where: eq(users.email, dto.email),
    });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const passwordHash = await this.crypto.hash(dto.password);
    const orgName =
      dto.organizationName ?? `${dto.email.split('@')[0]}'s Organization`;

    const [user] = await this.db
      .insert(users)
      .values({ email: dto.email, password_hash: passwordHash })
      .returning();

    const [org] = await this.db
      .insert(organizations)
      .values({ name: orgName, slug: sql`gen_random_uuid()` })
      .returning();

    await this.db.insert(organizationUsers).values({
      organization_id: org.id,
      user_id: user.id,
      role: 'admin',
    });

    const token = this.signToken(user.id, user.email);
    return { token, user: { id: user.id, email: user.email } };
  }

  async login(dto: LoginDto) {
    const user = await this.db.query.users.findFirst({
      where: eq(users.email, dto.email),
    });
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const valid = await this.crypto.compare(dto.password, user.password_hash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const token = this.signToken(user.id, user.email);
    return { token, user: { id: user.id, email: user.email } };
  }

  async createApiKey(dto: CreateApiKeyDto) {
    const project = await this.db.query.projects.findFirst({
      where: and(
        eq(projects.id, dto.projectId),
        eq(projects.organization_id, dto.organizationId),
      ),
    });
    if (!project) {
      throw new BadRequestException('Project not found in this organization');
    }

    const raw = randomBytes(32).toString('hex');
    const hash = createHash('sha256').update(raw).digest('hex');

    await this.db.insert(apiKeys).values({
      organization_id: dto.organizationId,
      project_id: dto.projectId,
      key_hash: hash,
      key_prefix: raw.slice(-4),
      label: dto.label,
    });

    return { key: raw, label: dto.label, keyPrefix: raw.slice(-4) };
  }

  async listApiKeys(orgId: string, projectId: string, userId: string) {
    await this.orgs.verifyMembership(orgId, userId);
    const project = await this.db.query.projects.findFirst({
      where: and(
        eq(projects.id, projectId),
        eq(projects.organization_id, orgId),
      ),
    });
    if (!project) throw new NotFoundException('Project not found');
    return this.db.query.apiKeys.findMany({
      where: and(
        eq(apiKeys.organization_id, orgId),
        eq(apiKeys.project_id, projectId),
      ),
      columns: {
        id: true,
        project_id: true,
        key_prefix: true,
        label: true,
        created_at: true,
      },
    });
  }

  async revokeApiKey(id: string) {
    const result = await this.db
      .delete(apiKeys)
      .where(eq(apiKeys.id, id))
      .returning({ id: apiKeys.id });
    if (result.length === 0) {
      throw new NotFoundException('API key not found');
    }
  }

  private signToken(userId: string, email: string): string {
    const expiresIn = Number(
      this.config.get<string>('JWT_EXPIRES_IN', '604800'),
    );
    return sign(
      { sub: userId, email },
      this.config.getOrThrow<string>('JWT_SECRET'),
      { expiresIn },
    );
  }
}
