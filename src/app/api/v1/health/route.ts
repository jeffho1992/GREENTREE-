import { apiJson, apiOptions } from "@/lib/api";
import { readDB } from "@/lib/db";
import { getEmailProviderInfo } from "@/lib/reminders";
import { getStorageInfo } from "@/lib/storage";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export function GET() {
  const db = readDB();
  const storage = getStorageInfo();
  const email = getEmailProviderInfo(db.settings);

  return apiJson({
    ok: true,
    service: "greentree-pms",
    version: "1.1.0",
    runtime: {
      storageProvider: storage.provider,
      s3BucketConfigured: Boolean(storage.bucket),
      emailProvider: email.provider,
      region: storage.region || email.region || process.env.AWS_REGION || "local",
    },
    timestamp: new Date().toISOString(),
  });
}
