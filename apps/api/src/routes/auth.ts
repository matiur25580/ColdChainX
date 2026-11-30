import { Router } from "express";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { User } from "../models/user.js";
import { RefreshSession } from "../models/refresh-session.js";
import { Membership } from "../models/membership.js";
import { env } from "../config/env.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireTrustedOrigin } from "../middleware/require-origin.js";
import { createAccessToken, createRefreshToken, hashRefreshToken } from "../services/auth-tokens.js";
import { ApiError } from "../utils/api-error.js";

export const authRouter = Router();
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: "draft-7", legacyHeaders: false });
const registerSchema = z.object({
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  displayName: z.string().trim().min(2).max(100),
  password: z.string().min(12).max(128)
});
const loginSchema = z.object({ email: z.string().trim().email().transform(value => value.toLowerCase()), password: z.string().min(1).max(128) });

function cookieValue(header: string | undefined): string | undefined {
  if (!header) return undefined;
  const item = header.split(";").map(value => value.trim()).find(value => value.startsWith("ccx_refresh="));
  return item?.slice("ccx_refresh=".length);
}
function setRefreshCookie(res: Parameters<Parameters<typeof authRouter.post>[1]>[1], token: string): void {
  const secure = env.COOKIE_SECURE ? "; Secure" : "";
  res.setHeader("Set-Cookie", `ccx_refresh=${token}; HttpOnly; SameSite=Lax; Path=/api/v1/auth; Max-Age=${env.REFRESH_TOKEN_TTL_DAYS * 86400}${secure}`);
}
function clearRefreshCookie(res: Parameters<Parameters<typeof authRouter.post>[1]>[1]): void {
  const secure = env.COOKIE_SECURE ? "; Secure" : "";
  res.setHeader("Set-Cookie", `ccx_refresh=; HttpOnly; SameSite=Lax; Path=/api/v1/auth; Max-Age=0${secure}`);
}
async function issueSession(userId: string, req: Parameters<Parameters<typeof authRouter.post>[1]>[0], res: Parameters<Parameters<typeof authRouter.post>[1]>[1]) {
  const token = createRefreshToken();
  await RefreshSession.create({
    user: userId, familyId: randomUUID(), tokenHash: hashRefreshToken(token),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000),
    userAgent: req.get("user-agent")?.slice(0, 500), ipAddress: req.ip
  });
  setRefreshCookie(res, token);
  return createAccessToken(userId);
}

authRouter.post("/register", authLimit, async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await User.create({ email: input.email, displayName: input.displayName, passwordHash });
    const accessToken = await issueSession(user.id, req, res);
    res.status(201).json({ data: { accessToken, user: { id: user.id, email: user.email, displayName: user.displayName } } });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return next(new ApiError(409, "EMAIL_EXISTS", "An account with this email already exists"));
    next(error);
  }
});

authRouter.post("/login", authLimit, async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const user = await User.findOne({ email: input.email }).select("+passwordHash");
    if (!user || user.status !== "active" || !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
    }
    const accessToken = await issueSession(user.id, req, res);
    res.json({ data: { accessToken, user: { id: user.id, email: user.email, displayName: user.displayName } } });
  } catch (error) { next(error); }
});

authRouter.post("/refresh", authLimit, requireTrustedOrigin, async (req, res, next) => {
  try {
    const token = cookieValue(req.get("cookie"));
    if (!token) throw new ApiError(401, "SESSION_REQUIRED", "A refresh session is required");
    const tokenHash = hashRefreshToken(token);
    const session = await RefreshSession.findOne({ tokenHash }).select("+tokenHash");
    if (!session) throw new ApiError(401, "SESSION_INVALID", "Refresh session is invalid");
    if (session.usedAt || session.revokedAt) {
      await RefreshSession.updateMany({ familyId: session.familyId, revokedAt: { $exists: false } }, { $set: { revokedAt: new Date() } });
      clearRefreshCookie(res);
      throw new ApiError(401, "REFRESH_REUSE_DETECTED", "Session reuse detected; sign in again");
    }
    if (session.expiresAt <= new Date()) throw new ApiError(401, "SESSION_EXPIRED", "Refresh session has expired");
    const user = await User.findOne({ _id: session.user, status: "active" });
    if (!user) {
      await RefreshSession.updateMany({ familyId: session.familyId, revokedAt: { $exists: false } }, { $set: { revokedAt: new Date() } });
      clearRefreshCookie(res);
      throw new ApiError(401, "ACCOUNT_INACTIVE", "Account is unavailable");
    }
    const consumed = await RefreshSession.findOneAndUpdate(
      { _id: session._id, usedAt: { $exists: false }, revokedAt: { $exists: false }, expiresAt: { $gt: new Date() } },
      { $set: { usedAt: new Date() } }, { new: true }
    );
    if (!consumed) {
      const latest = await RefreshSession.findById(session._id);
      if (latest?.usedAt) {
        await RefreshSession.updateMany({ familyId: session.familyId, revokedAt: { $exists: false } }, { $set: { revokedAt: new Date() } });
        clearRefreshCookie(res);
        throw new ApiError(401, "REFRESH_REUSE_DETECTED", "Session reuse detected; sign in again");
      }
      throw new ApiError(401, "SESSION_INVALID", "Refresh session is no longer valid");
    }
    const nextToken = createRefreshToken();
    const replacement = await RefreshSession.create({
      user: session.user, familyId: session.familyId, tokenHash: hashRefreshToken(nextToken),
      expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000),
      userAgent: req.get("user-agent")?.slice(0, 500), ipAddress: req.ip
    });
    const latest = await RefreshSession.findById(session._id).select("revokedAt");
    if (latest?.revokedAt) {
      await RefreshSession.updateOne({ _id: replacement._id }, { $set: { revokedAt: new Date() } });
      clearRefreshCookie(res);
      throw new ApiError(401, "REFRESH_REUSE_DETECTED", "Session reuse detected; sign in again");
    }
    setRefreshCookie(res, nextToken);
    res.json({ data: { accessToken: createAccessToken(user.id) } });
  } catch (error) { next(error); }
});

authRouter.post("/logout", requireTrustedOrigin, async (req, res, next) => {
  try {
    const token = cookieValue(req.get("cookie"));
    if (token) await RefreshSession.updateOne({ tokenHash: hashRefreshToken(token) }, { $set: { revokedAt: new Date() } });
    clearRefreshCookie(res);
    res.status(204).send();
  } catch (error) { next(error); }
});

authRouter.post("/logout-all", authenticate, requireTrustedOrigin, async (req, res, next) => {
  try {
    await RefreshSession.updateMany({ user: req.actor!.userId, revokedAt: { $exists: false } }, { $set: { revokedAt: new Date() } });
    clearRefreshCookie(res);
    res.status(204).send();
  } catch (error) { next(error); }
});

authRouter.get("/me", authenticate, async (req, res, next) => {
  try {
    const user = await User.findOne({ _id: req.actor!.userId, status: "active" }).select("email displayName");
    if (!user) throw new ApiError(401, "ACCOUNT_INACTIVE", "Account is unavailable");
    const memberships = await Membership.find({ user: user.id, status: "active" })
      .populate("organization", "name slug status").select("organization role status").lean();
    res.json({ data: { user: { id: user.id, email: user.email, displayName: user.displayName }, memberships } });
  } catch (error) { next(error); }
});
