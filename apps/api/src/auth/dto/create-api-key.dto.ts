import { IsString, IsUUID } from 'class-validator';

export class CreateApiKeyDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  projectId!: string;

  @IsString()
  label!: string;
}
