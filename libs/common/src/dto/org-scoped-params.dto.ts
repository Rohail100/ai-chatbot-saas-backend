import { IsUUID } from 'class-validator';

export class OrganizationScopedParams {
  @IsUUID()
  organizationId!: string;
}
