import { IsUUID, IsOptional, IsString, IsIn } from 'class-validator';

export class AddMemberDto {
  @IsUUID()
  userId!: string;

  @IsOptional()
  @IsString()
  @IsIn(['admin', 'member'])
  role?: string;
}
