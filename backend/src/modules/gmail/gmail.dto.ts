import type { GoogleGrant } from '../../lib/google-oauth.js';

export interface GmailConnectionDto {
  readonly email: string;
  readonly refresh_token_encrypted: string;
}

export interface ConnectGmailDto {
  readonly code: string;
  readonly state: string;
}

export interface GmailRepository {
  find(userId: string): Promise<GmailConnectionDto | null>;
  save(userId: string, connection: GmailConnectionDto): Promise<void>;
  remove(userId: string): Promise<void>;
}

export interface GoogleClient {
  exchangeCode(code: string): Promise<GoogleGrant | null>;
  revokeToken(refreshToken: string): Promise<void>;
}
