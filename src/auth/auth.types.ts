export interface AuthUser {
  id: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
    refreshTokens: false;
  }
}
