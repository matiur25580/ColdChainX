import type { Request, Response, NextFunction } from "express";
import { Types } from "mongoose";
import { Membership, type UtilityRole } from "../models/membership.js";
import { Organization } from "../models/organization.js";
import { ApiError } from "../utils/api-error.js";

const permissions: Record<UtilityRole, string[]> = {
  owner: ["organization:read", "members:read", "members:manage", "lots:manage", "lots:read", "products:manage", "products:read", "facilities:manage", "facilities:read", "shipments:quality_review", "shipments:record_custody", "shipments:assign", "shipments:manage", "shipments:read"],
  operations_administrator: ["organization:read", "members:read", "members:manage", "lots:manage", "lots:read", "products:manage", "products:read", "facilities:manage", "facilities:read", "shipments:quality_review", "shipments:record_custody", "shipments:assign", "shipments:manage", "shipments:read"],
  dispatcher: ["organization:read", "lots:read", "products:read", "facilities:read", "shipments:record_custody", "shipments:assign", "shipments:manage", "shipments:read"],
  warehouse_operator: ["organization:read", "lots:manage", "lots:read", "products:read", "facilities:manage", "facilities:read", "shipments:record_custody", "shipments:read"],
  carrier_user: ["organization:read", "shipments:record_custody", "shipments:read"],
  quality_reviewer: ["organization:read", "lots:manage", "lots:read", "products:read", "facilities:read", "shipments:quality_review", "shipments:record_custody", "shipments:read"],
  auditor: ["organization:read", "members:read", "lots:read", "products:read", "facilities:read", "shipments:read"],
  read_only_analyst: ["organization:read", "lots:read", "products:read", "facilities:read", "shipments:read"]
};

export function requireOrganizationPermission(permission: string) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawId = req.params.organizationId;
      const organizationId = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!req.actor || typeof organizationId !== "string" || !Types.ObjectId.isValid(organizationId)) {
        throw new ApiError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
      }
      const membership = await Membership.findOne({
        organization: organizationId, user: req.actor.userId, status: "active"
      }).lean();
      if (!membership) throw new ApiError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
      const organization = await Organization.findOne({ _id: organizationId, status: "active" }).select("_id").lean();
      if (!organization) throw new ApiError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
      if (!permissions[membership.role].includes(permission)) {
        throw new ApiError(403, "FORBIDDEN", "You do not have permission to perform this action");
      }
      req.organizationAccess = { organizationId, role: membership.role };
      next();
    } catch (error) { next(error); }
  };
}
