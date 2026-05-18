import type { Request } from "express";

export function stringParam(req: Request, key: string): string {
  const val = req.params[key];
  if (val === undefined || val === null) return "";
  return Array.isArray(val) ? (val[0] ?? "") : val;
}
