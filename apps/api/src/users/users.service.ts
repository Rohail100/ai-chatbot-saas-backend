import {
  Injectable,
  Inject,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { users, organizationUsers } from '@app/database/schema';
import { CryptoService } from '@app/common';
import type { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly crypto: CryptoService,
  ) {}

  async getMe(userId: string) {
    const user = await this.db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { id: true, email: true, created_at: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const organizations = await this.db.query.organizationUsers.findMany({
      where: eq(organizationUsers.user_id, userId),
      with: {
        organization: {
          columns: {
            id: true,
            name: true,
            slug: true,
            config: true,
            created_at: true,
          },
        },
      },
    });

    return { ...user, organizations };
  }

  async updateMe(userId: string, dto: UpdateUserDto) {
    if (dto.email) {
      const existing = await this.db.query.users.findFirst({
        where: eq(users.email, dto.email),
      });
      if (existing && existing.id !== userId) {
        throw new ConflictException('Email already in use');
      }
    }

    const values: Record<string, string> = {};
    if (dto.email) values.email = dto.email;
    if (dto.password)
      values.password_hash = await this.crypto.hash(dto.password);

    if (Object.keys(values).length === 0) {
      return this.getMe(userId);
    }

    const [updated] = await this.db
      .update(users)
      .set(values)
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        email: users.email,
        created_at: users.created_at,
      });

    return updated;
  }
}
