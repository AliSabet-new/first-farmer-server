import { jwtVerify } from "jose";

import type { Socket } from "socket.io";
import type { GatewayAuthConfig, TokenPayload } from "@/gateway/types";

const AUTH_COOKIE_NAME = "x-auth-access";
const BEARER_PREFIX = "Bearer ";
const RESERVED_PAYLOAD_KEYS = new Set(["userId", "role", "email", "iat", "exp", "nbf"]);

export class GatewayAuth {
  private readonly jwtSecret: string;
  private readonly tokenExtractor: (socket: Socket) => string | null;
  private readonly payloadValidator: (payload: TokenPayload) => boolean;

  constructor(config: GatewayAuthConfig) {
    if (!config.jwtSecret) {
      throw new Error("JWT_SECRET is required for WebSocket gateway authentication.");
    }

    this.jwtSecret = config.jwtSecret;
    this.tokenExtractor = config.tokenExtractor ?? this.defaultTokenExtractor.bind(this);
    this.payloadValidator = config.payloadValidator ?? this.defaultPayloadValidator.bind(this);
  }

  private defaultTokenExtractor(socket: Socket): string | null {
    // 1. Cookie (primary — matches how the client authenticates via HTTP)
    const fromCookie = this.getTokenFromCookie(socket);
    if (fromCookie) return fromCookie;

    // 2. handshake.auth.token
    const fromAuth = socket.handshake.auth?.token?.trim();
    if (fromAuth) return fromAuth;

    // 3. Authorization: Bearer header
    const fromBearer = this.bearerFromHeader(socket.handshake.headers.authorization);
    if (fromBearer) return fromBearer;

    // 4. query.token (fallback)
    const fromQuery = socket.handshake.query?.token;
    if (typeof fromQuery === "string" && fromQuery.trim()) return fromQuery.trim();

    return null;
  }

  private bearerFromHeader(authorization: string | undefined): string | null {
    if (!authorization?.startsWith(BEARER_PREFIX)) return null;
    return authorization.slice(BEARER_PREFIX.length).trim() || null;
  }

  private getTokenFromCookie(socket: Socket): string | null {
    const parsed = (socket.request as any).cookies as Record<string, string> | undefined;
    if (parsed?.[AUTH_COOKIE_NAME]) return parsed[AUTH_COOKIE_NAME].trim();

    const raw = socket.handshake.headers.cookie;
    if (!raw) return null;

    const match = raw.split(";").find((c) => c.trim().startsWith(`${AUTH_COOKIE_NAME}=`));
    if (!match) return null;

    const value = match.split("=").slice(1).join("=").trim();
    return value || null;
  }

  private defaultPayloadValidator(payload: TokenPayload): boolean {
    return typeof payload.userId === "number" && Number.isInteger(payload.userId) && payload.userId > 0;
  }

  private async verifyToken(token: string): Promise<TokenPayload> {
    try {
      const secret = new TextEncoder().encode(this.jwtSecret);
      const { payload } = await jwtVerify(token, secret);
      return payload as TokenPayload;
    } catch {
      throw new Error("توکن نامعتبر یا منقضی شده است.");
    }
  }

  private assignPayloadToSocket(socket: Socket, payload: TokenPayload): void {
    const { userId, role, email } = payload;

    // Core fields
    socket.data.userId = userId;
    socket.data.role = role;
    socket.data.email = email;

    // Custom fields
    for (const [key, value] of Object.entries(payload)) {
      if (!RESERVED_PAYLOAD_KEYS.has(key)) {
        socket.data[key] = value;
      }
    }
  }

  private emitAuthError(socket: Socket, message: string): void {
    socket.emit("error", { message });
  }

  createMiddleware() {
    return async (socket: Socket, next: (err?: Error) => void) => {
      try {
        const token = this.tokenExtractor(socket);
        if (!token) {
          return next(new Error("احراز هویت الزامی است. لطفاً توکن خود را ارسال کنید."));
        }

        const payload = await this.verifyToken(token);
        if (!this.payloadValidator(payload)) {
          return next(new Error("اطلاعات توکن نامعتبر است."));
        }

        this.assignPayloadToSocket(socket, payload);
        console.log(`✓ WS: ${socket.id} - User: ${payload.userId}`);
        next();
      } catch (error) {
        const message = error instanceof Error ? error.message : "خطا در احراز هویت.";
        console.error(`✗ WS auth failed: ${socket.id} - ${message}`);
        next(new Error(message));
      }
    };
  }

  requireAuth(handler: (socket: Socket, ...args: any[]) => void | Promise<void>) {
    return async (socket: Socket, ...args: any[]) => {
      if (!socket.data.userId) {
        this.emitAuthError(socket, "احراز هویت الزامی است.");
        return;
      }
      return handler(socket, ...args);
    };
  }

  requireRole(roles: string[], handler: (socket: Socket, ...args: any[]) => void | Promise<void>) {
    return async (socket: Socket, ...args: any[]) => {
      if (!socket.data.userId) {
        this.emitAuthError(socket, "احراز هویت الزامی است.");
        return;
      }
      if (!socket.data.role || !roles.includes(socket.data.role as string)) {
        this.emitAuthError(socket, "شما اجازه این عملیات را ندارید.");
        return;
      }
      return handler(socket, ...args);
    };
  }
}
