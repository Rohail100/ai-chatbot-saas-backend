import { IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateApiKeyDto {
  @IsUUID()
  organizationId!: string;

  @IsOptional()
  @IsUUID()
  projectId?: string;

  @IsString()
  label!: string;
}
