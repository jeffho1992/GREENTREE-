import fs from "node:fs";
import path from "node:path";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getUploadDir } from "./db";

export interface StorageInfo {
  provider: "s3" | "local";
  bucket?: string;
  region?: string;
  prefix?: string;
  dataDir: string;
}

const MIME_MAP: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  csv: "text/csv; charset=utf-8",
  txt: "text/plain; charset=utf-8",
};

export function contentTypeFor(fileName: string): string {
  const ext = path.basename(fileName).split(".").pop()?.toLowerCase() ?? "";
  return MIME_MAP[ext] ?? "application/octet-stream";
}

export function sanitizeFileName(name: string): string {
  return path.basename(name).replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function getStorageInfo(): StorageInfo {
  const bucket = process.env.AWS_S3_BUCKET?.trim();
  const dataDir = process.env.GREENTREE_DATA_DIR || path.join(process.cwd(), "data");
  if (bucket) {
    return {
      provider: "s3",
      bucket,
      region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "eu-west-2",
      prefix: (process.env.AWS_S3_PREFIX || "uploads/").replace(/^\/+/, ""),
      dataDir,
    };
  }
  return { provider: "local", dataDir };
}

let cachedS3: { key: string; client: S3Client } | null = null;

function getS3Client(region: string): S3Client {
  const endpoint = process.env.AWS_S3_ENDPOINT?.trim() || "";
  const cacheKey = `${region}|${endpoint}`;
  if (cachedS3 && cachedS3.key === cacheKey) return cachedS3.client;
  const client = new S3Client({
    region,
    ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
  });
  cachedS3 = { key: cacheKey, client };
  return client;
}

function objectKey(info: StorageInfo, fileName: string): string {
  const safe = path.basename(fileName);
  const prefix = info.prefix ? (info.prefix.endsWith("/") ? info.prefix : `${info.prefix}/`) : "";
  return `${prefix}${safe}`;
}

export async function saveUpload(fileName: string, data: Buffer | Uint8Array): Promise<void> {
  const safe = path.basename(fileName);
  const info = getStorageInfo();
  if (info.provider === "s3" && info.bucket) {
    const client = getS3Client(info.region!);
    await client.send(
      new PutObjectCommand({
        Bucket: info.bucket,
        Key: objectKey(info, safe),
        Body: Buffer.from(data),
        ContentType: contentTypeFor(safe),
        ServerSideEncryption: "AES256",
      })
    );
    return;
  }
  const dir = getUploadDir();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, safe), Buffer.from(data));
}

export async function readUpload(fileName: string): Promise<{ buffer: Buffer; contentType: string } | null> {
  const safe = path.basename(fileName);
  const info = getStorageInfo();
  if (info.provider === "s3" && info.bucket) {
    const client = getS3Client(info.region!);
    try {
      const res = await client.send(
        new GetObjectCommand({
          Bucket: info.bucket,
          Key: objectKey(info, safe),
        })
      );
      if (!res.Body) return null;
      const bytes = await res.Body.transformToByteArray();
      return {
        buffer: Buffer.from(bytes),
        contentType: res.ContentType || contentTypeFor(safe),
      };
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NoSuchKey" || name === "NotFound") return null;
      throw err;
    }
  }
  const fp = path.join(getUploadDir(), safe);
  if (!fs.existsSync(fp)) return null;
  return {
    buffer: fs.readFileSync(fp),
    contentType: contentTypeFor(safe),
  };
}

export async function deleteUploadFile(fileName?: string): Promise<void> {
  if (!fileName) return;
  const safe = path.basename(fileName);
  const info = getStorageInfo();
  if (info.provider === "s3" && info.bucket) {
    const client = getS3Client(info.region!);
    try {
      await client.send(
        new DeleteObjectCommand({
          Bucket: info.bucket,
          Key: objectKey(info, safe),
        })
      );
    } catch {
      // Ignore already-deleted objects
    }
    return;
  }
  try {
    fs.unlinkSync(path.join(getUploadDir(), safe));
  } catch {
    // already gone
  }
}
