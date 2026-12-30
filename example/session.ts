import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Stands for the login of your application: `<user>.<signature>`. It never expires, so use your own instead. */
export const sessionToken = (user: string, secret: string): string =>
  `${user}.${createHmac('sha256', secret).update(user).digest('hex')}`;

interface SessionRequest {
  headers: { authorization?: string };
  user?: string;
}

@Injectable()
export class SessionGuard implements CanActivate {
  readonly #secret: string;

  constructor(config: ConfigService) {
    this.#secret = config.getOrThrow<string>('SESSION_SECRET');
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    const token = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1] ?? '';
    const user = token.slice(0, Math.max(0, token.lastIndexOf('.')));
    const [given, wanted] = [Buffer.from(token), Buffer.from(sessionToken(user, this.#secret))];
    if (!user || given.length !== wanted.length || !timingSafeEqual(given, wanted)) throw new UnauthorizedException();
    request.user = user;
    return true;
  }
}

/** The user that `SessionGuard` has recognized. */
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<SessionRequest>().user,
);
