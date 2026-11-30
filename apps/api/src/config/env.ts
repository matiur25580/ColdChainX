import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1).default("mongodb://127.0.0.1:27017/coldchainx"),
  CLIENT_ORIGIN: z.string().url().default("http://localhost:5173"),
  JWT_SECRET: z.string().min(32).default("coldchainx-local-development-secret-change-me"),
  JWT_ISSUER: z.string().min(1).default("coldchainx-api"),
  JWT_AUDIENCE: z.string().min(1).default("coldchainx-web"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  COOKIE_SECURE: z.enum(["true", "false"]).default("false").transform(value => value === "true")
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Invalid environment configuration: ${parsed.error.issues.map(issue => issue.path.join(".")).join(", ")}`);
}
if (parsed.data.NODE_ENV === "production" && parsed.data.JWT_SECRET === "coldchainx-local-development-secret-change-me") {
  throw new Error("JWT_SECRET must be configured with a unique production secret");
}
if (parsed.data.NODE_ENV === "production" && !parsed.data.COOKIE_SECURE) {
  throw new Error("COOKIE_SECURE=true is required in production");
}
export const env = parsed.data;
