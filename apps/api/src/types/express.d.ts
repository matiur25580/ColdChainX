import type { UtilityRole } from "../models/membership.js";

declare global {
  namespace Express {
    interface Request {
      actor?: { userId: string };
      organizationAccess?: { organizationId: string; role: UtilityRole };
    }
  }
}
export {};
