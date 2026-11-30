import "dotenv/config";
import { z } from "zod";
const schema=z.object({NODE_ENV:z.enum(["development","test","production"]).default("development"),PORT:z.coerce.number().int().positive().default(4000),MONGODB_URI:z.string().min(1).default("mongodb://127.0.0.1:27017/coldchainx"),CLIENT_ORIGIN:z.string().url().default("http://localhost:5173")});
const parsed=schema.safeParse(process.env);
if(!parsed.success) throw new Error(`Invalid environment configuration: ${parsed.error.issues.map(i=>i.path.join(".")).join(", ")}`);
export const env=parsed.data;
