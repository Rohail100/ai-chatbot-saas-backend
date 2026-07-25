import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard, Public, UuidParams, OrganizationScopedParams } from '@app/common';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { CreateApiKeyDto } from './dto/create-api-key.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Public()
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('api-keys')
  listApiKeys(@Query() query: OrganizationScopedParams) {
    return this.auth.listApiKeys(query.organizationId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('api-keys')
  createApiKey(@Body() dto: CreateApiKeyDto) {
    return this.auth.createApiKey(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('api-keys/:id')
  revokeApiKey(@Param() params: UuidParams) {
    return this.auth.revokeApiKey(params.id);
  }
}
