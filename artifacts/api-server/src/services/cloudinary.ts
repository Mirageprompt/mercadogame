import { v2 as cloudinary } from "cloudinary";
import { logger } from "../lib/logger.js";

let configured = false;

function ensureConfigured(): boolean {
  if (configured) return true;

  const cloudName = process.env["CLOUDINARY_CLOUD_NAME"];
  const apiKey = process.env["CLOUDINARY_API_KEY"];
  const apiSecret = process.env["CLOUDINARY_API_SECRET"];

  if (!cloudName || !apiKey || !apiSecret) {
    logger.warn("[Cloudinary] Variáveis de ambiente não configuradas — uploads desabilitados.");
    return false;
  }

  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
  configured = true;
  logger.info("[Cloudinary] SDK configurado.");
  return true;
}

export interface UploadResult {
  url: string;
  publicId: string;
}

export async function uploadImage(dataUri: string, folder: string): Promise<UploadResult> {
  if (!ensureConfigured()) {
    throw new Error("Cloudinary não configurado.");
  }

  const result = await cloudinary.uploader.upload(dataUri, {
    folder,
    resource_type: "image",
    transformation: [{ quality: "auto:good", fetch_format: "auto" }],
  });

  return { url: result.secure_url, publicId: result.public_id };
}

export async function deleteImage(publicId: string): Promise<void> {
  if (!ensureConfigured()) return;
  await cloudinary.uploader.destroy(publicId);
}
