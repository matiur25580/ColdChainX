import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env.js";
import { ApiError } from "../utils/api-error.js";

export function requireTrustedOrigin(req: Request, _res: Response, next: NextFunction): void {
  if (req.get("origin") !== env.CLIENT_ORIGIN) {
    next(new ApiError(403, "UNTRUSTED_ORIGIN", "Request origin is not allowed"));
    return;
  }
  next();
}
