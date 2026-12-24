import { readDB } from "./db";
import type { DB } from "./types";

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-API-Key",
};

export function apiOptions(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export function apiJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
}

export function apiError(message: string, status = 400): Response {
  return apiJson({ error: message }, status);
}

export function apiPdf(bytes: Uint8Array, filename: string): Response {
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      ...CORS_HEADERS,
    },
  });
}

export function requireAuth(req: Request, db?: DB): Response | null {
  const store = db ?? readDB();
  const configuredKey = (store.settings.apiKey || process.env.GREENTREE_API_KEY || "").trim();
  if (!configuredKey) return null;

  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  const headerKey = (req.headers.get("x-api-key") || "").trim();
  const urlKey = new URL(req.url).searchParams.get("apiKey")?.trim() || "";

  if (bearer === configuredKey || headerKey === configuredKey || urlKey === configuredKey) {
    return null;
  }
  return apiError("Unauthorized: invalid or missing API key", 401);
}
