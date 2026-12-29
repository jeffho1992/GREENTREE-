import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { contentTypeFor, deleteUploadFile, getStorageInfo, readUpload, sanitizeFileName, saveUpload } from "../storage";
import { getEmailProviderInfo, isSmtpConfigured } from "../reminders";
import type { AppSettings } from "../types";

const baseSettings: AppSettings = {
  landlord: { name: "Test", company: "", address: "", email: "landlord@example.com", phone: "", bankDetails: "" },
  smtp: { host: "", port: 587, secure: false, user: "", pass: "", from: "" },
  reminders: { enabled: true, rentDueDaysBefore: 5, rentOverdueEnabled: true, docExpiryDaysBefore: 60, ccLandlord: false },
  apiKey: "",
};

describe("AWS Storage & SES Provider", () => {
  let tmpDir = "";
  const origEnv = { ...process.env };

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "greentree-aws-test-"));
    process.env.GREENTREE_DATA_DIR = tmpDir;
    delete process.env.AWS_S3_BUCKET;
    delete process.env.AWS_S3_PREFIX;
    delete process.env.AWS_REGION;
    delete process.env.AWS_SES_ENABLED;
    delete process.env.AWS_SES_FROM;
    delete process.env.AWS_SES_REGION;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_FROM;
  });

  afterEach(() => {
    process.env = { ...origEnv };
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("uses local storage by default and supports save/read/delete with path sanitization", async () => {
    expect(getStorageInfo().provider).toBe("local");
    expect(sanitizeFileName("../bad path/cert (1).pdf")).toBe("cert__1_.pdf");
    expect(contentTypeFor("cp12.pdf")).toBe("application/pdf");

    await saveUpload("test-cert.pdf", Buffer.from("PDF-DATA"));
    const read = await readUpload("nested/../test-cert.pdf");
    expect(read).not.toBeNull();
    expect(read?.buffer.toString()).toBe("PDF-DATA");
    expect(read?.contentType).toBe("application/pdf");

    await deleteUploadFile("test-cert.pdf");
    expect(await readUpload("test-cert.pdf")).toBeNull();
  });

  it("reports S3 storage config when AWS_S3_BUCKET is set", () => {
    process.env.AWS_S3_BUCKET = "greentree-docs-prod";
    process.env.AWS_REGION = "eu-west-2";
    process.env.AWS_S3_PREFIX = "/compliance/";

    const info = getStorageInfo();
    expect(info.provider).toBe("s3");
    expect(info.bucket).toBe("greentree-docs-prod");
    expect(info.region).toBe("eu-west-2");
    expect(info.prefix).toBe("compliance/");
  });

  it("selects AWS SES when AWS_SES_ENABLED or AWS_SES_FROM is configured, else falls back to SMTP", () => {
    expect(getEmailProviderInfo(baseSettings).provider).toBe("none");
    expect(isSmtpConfigured(baseSettings)).toBe(false);

    process.env.AWS_SES_ENABLED = "true";
    process.env.AWS_SES_FROM = "GreenTree <noreply@greentree.co.uk>";
    process.env.AWS_SES_REGION = "eu-west-2";
    const sesInfo = getEmailProviderInfo(baseSettings);
    expect(sesInfo.provider).toBe("ses");
    expect(sesInfo.from).toBe("GreenTree <noreply@greentree.co.uk>");
    expect(sesInfo.region).toBe("eu-west-2");
    expect(isSmtpConfigured(baseSettings)).toBe(true);

    delete process.env.AWS_SES_ENABLED;
    delete process.env.AWS_SES_FROM;
    const smtpSettings: AppSettings = {
      ...baseSettings,
      smtp: { ...baseSettings.smtp, host: "smtp.example.com", from: "noreply@example.com" },
    };
    expect(getEmailProviderInfo(smtpSettings).provider).toBe("smtp");
  });
});
