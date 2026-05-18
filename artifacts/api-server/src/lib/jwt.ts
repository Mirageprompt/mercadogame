import jwt from "jsonwebtoken";

const jwtSecret = process.env["JWT_SECRET"];

if (!jwtSecret) {
  throw new Error("JWT_SECRET nao configurado. Defina a variavel de ambiente.");
}

if (jwtSecret.length < 32) {
  throw new Error("JWT_SECRET deve ter no minimo 32 caracteres.");
}

const JWT_SECRET: string = jwtSecret;
const JWT_EXPIRES_IN = "7d"; // 7 dias — seguro e funcional para mobile

export interface JwtPayload {
  userId: string;
  role: string;
  iat?: number;
  exp?: number;
}

export function signToken(payload: Omit<JwtPayload, "iat" | "exp">): string {
  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
    algorithm: "HS256",
  });
}

export function verifyToken(token: string): JwtPayload {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      algorithms: ["HS256"],
    });
    return decoded as JwtPayload;
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new Error("TOKEN_EXPIRED");
    }
    if (err instanceof jwt.JsonWebTokenError) {
      throw new Error("TOKEN_INVALID");
    }
    throw err;
  }
}
