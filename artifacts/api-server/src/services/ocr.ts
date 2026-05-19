/**
 * Serviço de OCR para validação automática de entrega
 *
 * Fluxo:
 * 1. Baixa o vídeo do Cloudinary
 * 2. Extrai frames a cada 2 segundos com ffmpeg
 * 3. Roda Tesseract.js em cada frame buscando o código de verificação
 * 4. Retorna true se o código foi encontrado em pelo menos 1 frame
 */

import { createWorker } from "tesseract.js";
import ffmpeg from "fluent-ffmpeg";
import ffmpegPath from "ffmpeg-static";
import { promises as fs } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { randomBytes } from "crypto";
import { logger } from "../lib/logger.js";

// Aponta ffmpeg para o binário estático incluído no pacote
if (ffmpegPath) {
  ffmpeg.setFfmpegPath(ffmpegPath);
}

/**
 * Baixa um arquivo de URL para um caminho temporário local
 */
async function downloadFile(url: string, destPath: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Falha ao baixar arquivo: ${response.status}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  await fs.writeFile(destPath, buffer);
}

/**
 * Extrai frames de um vídeo a cada N segundos
 * Retorna lista de caminhos dos frames gerados
 */
async function extractFrames(videoPath: string, outputDir: string, fps = 0.5): Promise<string[]> {
  return new Promise((resolve, reject) => {
    ffmpeg(videoPath)
      .outputOptions([
        `-vf fps=${fps}`,   // 1 frame a cada 2s (fps=0.5)
        "-frames:v 60",     // máximo 60 frames (2 min de vídeo)
        "-q:v 3",           // qualidade razoável para OCR
      ])
      .output(join(outputDir, "frame_%03d.jpg"))
      .on("end", async () => {
        try {
          const files = await fs.readdir(outputDir);
          const frames = files
            .filter((f) => f.startsWith("frame_") && f.endsWith(".jpg"))
            .map((f) => join(outputDir, f))
            .sort();
          resolve(frames);
        } catch (err) {
          reject(err);
        }
      })
      .on("error", reject)
      .run();
  });
}

/**
 * Normaliza texto extraído por OCR para comparação robusta
 * Remove espaços extras, converte para maiúsculas, remove chars confusos
 */
function normalizeOcrText(text: string): string {
  return text
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/[O0]/g, "0") // O e 0 são confundidos pelo OCR
    .replace(/[I1L]/g, "1") // I, 1 e L também
    .trim();
}

/**
 * Valida se o código de verificação aparece em algum frame do vídeo
 *
 * @param videoUrl  URL pública do vídeo no Cloudinary
 * @param code      Código de verificação (ex: MG-7X4K-2023)
 * @returns         { found: boolean, framesAnalyzed: number }
 */
export async function validateVideoCode(
  videoUrl: string,
  code: string,
): Promise<{ found: boolean; framesAnalyzed: number }> {
  const sessionId = randomBytes(8).toString("hex");
  const workDir = join(tmpdir(), `mg-ocr-${sessionId}`);
  const videoPath = join(workDir, "video.mp4");

  logger.info({ sessionId, code }, "OCR: iniciando validação de vídeo");

  try {
    await fs.mkdir(workDir, { recursive: true });

    // 1. Baixar o vídeo
    await downloadFile(videoUrl, videoPath);
    logger.info({ sessionId }, "OCR: vídeo baixado");

    // 2. Extrair frames
    const frames = await extractFrames(videoPath, workDir);
    logger.info({ sessionId, frames: frames.length }, "OCR: frames extraídos");

    if (frames.length === 0) {
      return { found: false, framesAnalyzed: 0 };
    }

    // 3. Inicializar worker Tesseract (português + inglês para cobrir ambos)
    const worker = await createWorker("eng");
    await worker.setParameters({
      tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-",
    });

    const normalizedCode = normalizeOcrText(code);
    let found = false;

    // 4. Analisar cada frame
    for (const framePath of frames) {
      try {
        const { data } = await worker.recognize(framePath);
        const normalized = normalizeOcrText(data.text);

        if (normalized.includes(normalizedCode)) {
          logger.info({ sessionId, frame: framePath, code }, "OCR: código encontrado");
          found = true;
          break;
        }
      } catch (frameErr) {
        logger.warn({ sessionId, framePath, err: frameErr }, "OCR: erro ao analisar frame, pulando");
      }
    }

    await worker.terminate();

    logger.info({ sessionId, found, framesAnalyzed: frames.length }, "OCR: validação concluída");
    return { found, framesAnalyzed: frames.length };

  } finally {
    // Limpar arquivos temporários sempre
    try {
      await fs.rm(workDir, { recursive: true, force: true });
    } catch (cleanupErr) {
      logger.warn({ sessionId, err: cleanupErr }, "OCR: falha ao limpar temp");
    }
  }
}
