import type { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../services/auth-tokens.js";
import { ApiError } from "../utils/api-error.js";

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  try {
    const header = req.get("authorization") ?? "";
    const match = /^Bearer ([A-Za-z0-9._-]+)$/.exec(header);
    if (!match) throw new ApiError(401, "UNAUTHENTICATED", "Authentication is required");
    req.actor = { userId: verifyAccessToken(match[1]) };
    next();
  } catch (error) {
    next(error instanceof ApiError ? error : new ApiError(401, "INVALID_TOKEN", "Authentication token is invalid or expired"));
  }
}
