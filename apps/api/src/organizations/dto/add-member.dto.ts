import { IsUUID, IsOptional, IsString, IsIn, IsEmail } from 'class-validator';

export class AddMemberDto {
  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @IsIn(['admin', 'member'])
  role?: string;
}
