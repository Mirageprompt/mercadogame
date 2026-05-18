import jwt from "jsonwebtoken";

const jwtSecret = process.env["JWT_SECRET"];

if (!jwtSecret) {
  throw new Error("JWT_SECRET environment variable is required but not set.");
}

const JWT_SECRET: string = jwtSecret;
const JWT_EXPIRES_IN = "30d";

export interface JwtPayload {
  userId: string;
  role: string;
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

export function verifyToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, JWT_SECRET);
  return decoded as JwtPayload;
}
