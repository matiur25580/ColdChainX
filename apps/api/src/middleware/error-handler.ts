import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { ApiError } from "../utils/api-error.js";

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Request validation failed", details: error.issues.map(issue => ({ path: issue.path.join("."), message: issue.message })) } });
    return;
  }
  if (error instanceof ApiError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }
  const status = typeof error?.status === "number" ? error.status : 500;
  const message = status >= 500 ? "An unexpected server error occurred" : String(error.message ?? "Request failed");
  if (status >= 500) console.error("Unhandled request error", error);
  res.status(status).json({ error: { code: status >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR", message } });
};
