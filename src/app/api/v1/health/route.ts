import { apiJson, apiOptions } from "@/lib/api";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export function GET() {
  return apiJson({
    ok: true,
    service: "greentree-pms",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
  });
}
