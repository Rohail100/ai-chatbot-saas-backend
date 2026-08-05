import {
  Injectable,
  Inject,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { eq, and, sql } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { organizations, organizationUsers, users } from '@app/database/schema';
import type { CreateOrganizationDto } from './dto/create-organization.dto';
import type { UpdateOrganizationDto } from './dto/update-organization.dto';

@Injectable()
export class OrganizationsService {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  async verifyMembership(orgId: string, userId: string) {
    const membership = await this.db.query.organizationUsers.findFirst({
      where: and(
        eq(organizationUsers.organization_id, orgId),
        eq(organizationUsers.user_id, userId),
      ),
    });
    if (!membership) throw new NotFoundException('Organization not found');
    return membership;
  }

  async verifyAdmin(orgId: string, userId: string) {
    const membership = await this.verifyMembership(orgId, userId);
    if (membership.role !== 'admin')
      throw new ForbiddenException('Admin access required');
    return membership;
  }

  async create(userId: string, dto: CreateOrganizationDto) {
    const slug = dto.slug ?? sql`gen_random_uuid()`;
    const [org] = await this.db
      .insert(organizations)
      .values({ name: dto.name, slug })
      .returning();
    await this.db.insert(organizationUsers).values({
      organization_id: org.id,
      user_id: userId,
      role: 'admin',
    });
    return org;
  }

  async list(userId: string) {
    return this.db.query.organizationUsers.findMany({
      where: eq(organizationUsers.user_id, userId),
      with: {
        organization: {
          columns: { id: true, name: true, slug: true, created_at: true },
        },
      },
    });
  }

  async get(orgId: string, userId: string) {
    await this.verifyMembership(orgId, userId);
    const org = await this.db.query.organizations.findFirst({
      where: eq(organizations.id, orgId),
    });
    if (!org) throw new NotFoundException('Organization not found');
    return org;
  }

  async update(orgId: string, userId: string, dto: UpdateOrganizationDto) {
    await this.verifyAdmin(orgId, userId);
    const values: Record<string, unknown> = {};
    if (dto.name !== undefined) values.name = dto.name;
    if (dto.slug !== undefined) values.slug = dto.slug;
    if (Object.keys(values).length === 0) return this.get(orgId, userId);

    const [updated] = await this.db
      .update(organizations)
      .set(values)
      .where(eq(organizations.id, orgId))
      .returning();
    return updated;
  }

  async remove(orgId: string, userId: string) {
    await this.verifyAdmin(orgId, userId);
    await this.db.delete(organizations).where(eq(organizations.id, orgId));
  }

  async addMember(
    orgId: string,
    userId: string,
    targetUserId: string | undefined,
    email: string | undefined,
    role: 'admin' | 'member',
  ) {
    await this.verifyAdmin(orgId, userId);

    if (!targetUserId && !email) {
      throw new BadRequestException('Either userId or email is required');
    }

    let resolvedUserId = targetUserId;
    if (email) {
      const userByEmail = await this.db.query.users.findFirst({
        where: eq(users.email, email),
      });
      if (!userByEmail)
        throw new NotFoundException('User not found with that email');
      resolvedUserId = userByEmail.id;
    }

    const existing = await this.db.query.organizationUsers.findFirst({
      where: and(
        eq(organizationUsers.organization_id, orgId),
        eq(organizationUsers.user_id, resolvedUserId!),
      ),
    });
    if (existing) throw new ConflictException('User is already a member');

    await this.db.insert(organizationUsers).values({
      organization_id: orgId,
      user_id: resolvedUserId!,
      role,
    });

    return { organization_id: orgId, user_id: resolvedUserId, role };
  }

  async listMembers(orgId: string, userId: string) {
    await this.verifyMembership(orgId, userId);
    return this.db.query.organizationUsers.findMany({
      where: eq(organizationUsers.organization_id, orgId),
      with: { user: { columns: { id: true, email: true, created_at: true } } },
    });
  }

  async updateMemberRole(
    orgId: string,
    userId: string,
    targetUserId: string,
    role: 'admin' | 'member',
  ) {
    await this.verifyAdmin(orgId, userId);
    // Prevent demoting the last admin
    if (userId === targetUserId && role === 'member') {
      const admins = await this.db.query.organizationUsers.findMany({
        where: and(
          eq(organizationUsers.organization_id, orgId),
          eq(organizationUsers.role, 'admin'),
        ),
      });
      if (admins.length === 1) {
        throw new BadRequestException('Cannot demote the last admin');
      }
    }
    const [updated] = await this.db
      .update(organizationUsers)
      .set({ role })
      .where(
        and(
          eq(organizationUsers.organization_id, orgId),
          eq(organizationUsers.user_id, targetUserId),
        ),
      )
      .returning();
    if (!updated) throw new NotFoundException('Member not found');
    return updated;
  }

  async removeMember(orgId: string, userId: string, targetUserId: string) {
    await this.verifyAdmin(orgId, userId);
    if (userId === targetUserId) {
      const admins = await this.db.query.organizationUsers.findMany({
        where: and(
          eq(organizationUsers.organization_id, orgId),
          eq(organizationUsers.role, 'admin'),
        ),
      });
      if (admins.length === 1) {
        throw new BadRequestException('Cannot remove the last admin');
      }
    }
    const result = await this.db
      .delete(organizationUsers)
      .where(
        and(
          eq(organizationUsers.organization_id, orgId),
          eq(organizationUsers.user_id, targetUserId),
        ),
      )
      .returning({ user_id: organizationUsers.user_id });
    if (result.length === 0) throw new NotFoundException('Member not found');
  }
}
