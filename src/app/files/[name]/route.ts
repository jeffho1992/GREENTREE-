import fs from "node:fs";
import path from "node:path";
import { getUploadDir } from "@/lib/db";

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const safe = path.basename(name); // prevent path traversal
  const filePath = path.join(getUploadDir(), safe);
  if (!fs.existsSync(filePath)) {
    return new Response("Not found", { status: 404 });
  }
  const ext = safe.split(".").pop()?.toLowerCase() ?? "";
  const buf = fs.readFileSync(filePath);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": MIME[ext] ?? "application/octet-stream",
      "Content-Disposition": `inline; filename="${safe}"`,
    },
  });
}
