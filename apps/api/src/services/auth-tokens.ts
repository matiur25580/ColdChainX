import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
export function createRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}
export function createAccessToken(userId: string): string {
  return jwt.sign({}, env.JWT_SECRET, {
    algorithm: "HS256", subject: userId, issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE, expiresIn: "15m"
  });
}
export function verifyAccessToken(token: string): string {
  const payload = jwt.verify(token, env.JWT_SECRET, {
    algorithms: ["HS256"], issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE
  });
  if (typeof payload === "string" || !payload.sub) throw new Error("Invalid access token subject");
  return payload.sub;
}
