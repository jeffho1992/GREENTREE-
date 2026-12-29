import { Badge, Card, Field, PrimaryButton, StatCard, TextArea, TextInput } from "@/components/ui";
import { updateSettings } from "@/lib/actions";
import { readDB } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { getEmailProviderInfo, isSmtpConfigured } from "@/lib/reminders";
import { getStorageInfo } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const t = await getT();
  const db = readDB();
  const sp = await searchParams;
  const { landlord, smtp, reminders, apiKey } = db.settings;
  const emailReady = isSmtpConfigured(db.settings);
  const emailInfo = getEmailProviderInfo(db.settings);
  const storageInfo = getStorageInfo();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">{t.settings.title}</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Landlord profile, AWS cloud infrastructure status, email delivery (SES / SMTP), and shared API security
          </p>
        </div>
        {sp.saved === "1" && <Badge color="green">{t.settings.saved}</Badge>}
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Document Storage"
          value={storageInfo.provider === "s3" ? "AWS S3" : "Local / EFS"}
          sublabel={storageInfo.provider === "s3" ? `${storageInfo.bucket} (${storageInfo.region})` : storageInfo.dataDir}
          tone={storageInfo.provider === "s3" ? "positive" : "neutral"}
        />
        <StatCard
          label="Email Transport"
          value={emailInfo.provider === "ses" ? "AWS SES" : emailInfo.provider === "smtp" ? "SMTP" : "Unconfigured"}
          sublabel={emailInfo.from || "Set AWS_SES_FROM or SMTP"}
          tone={emailReady ? "positive" : "warning"}
        />
        <StatCard
          label="API Protection"
          value={apiKey || process.env.GREENTREE_API_KEY ? "Protected" : "Open"}
          sublabel={process.env.GREENTREE_API_KEY ? "Managed via ENV" : apiKey ? "Saved in DB" : "Optional API Key"}
          tone={apiKey || process.env.GREENTREE_API_KEY ? "positive" : "neutral"}
        />
        <StatCard
          label="Auto Reminders"
          value={reminders.enabled ? "Enabled" : "Paused"}
          sublabel={`Rent: ${reminders.rentDueDaysBefore}d · Docs: ${reminders.docExpiryDaysBefore}d`}
          tone={reminders.enabled ? "positive" : "neutral"}
        />
      </div>

      <Card title="AWS Cloud Runtime Configuration">
        <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
          <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="font-semibold text-zinc-900 dark:text-zinc-100">Amazon S3 Uploads</div>
            <p className="mt-1 text-zinc-500 dark:text-zinc-400">
              Set <code className="font-mono">AWS_S3_BUCKET</code> &amp; <code className="font-mono">AWS_REGION</code> to store compliance PDFs with AES-256 encryption.
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="font-semibold text-zinc-900 dark:text-zinc-100">Amazon SES Email</div>
            <p className="mt-1 text-zinc-500 dark:text-zinc-400">
              Set <code className="font-mono">AWS_SES_ENABLED=true</code> &amp; <code className="font-mono">AWS_SES_FROM</code> to send reminders &amp; Move-in Packs via SES v2.
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="font-semibold text-zinc-900 dark:text-zinc-100">ECS Fargate + EFS</div>
            <p className="mt-1 text-zinc-500 dark:text-zinc-400">
              Mount EFS at <code className="font-mono">GREENTREE_DATA_DIR=/mnt/efs/greentree</code> via <code className="font-mono">aws/cloudformation.yaml</code>.
            </p>
          </div>
        </div>
      </Card>

      <form action={updateSettings} className="space-y-6">
        <Card title={t.settings.landlordSection}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t.settings.landlordName}>
              <TextInput name="landlordName" defaultValue={landlord.name} required />
            </Field>
            <Field label={t.settings.company}>
              <TextInput name="company" defaultValue={landlord.company} />
            </Field>
            <Field label={t.settings.email}>
              <TextInput name="email" type="email" defaultValue={landlord.email} />
            </Field>
            <Field label={t.settings.phone}>
              <TextInput name="phone" defaultValue={landlord.phone} />
            </Field>
            <Field label={t.settings.address}>
              <TextInput name="address" defaultValue={landlord.address} />
            </Field>
            <Field label={t.settings.bankDetails}>
              <TextArea name="bankDetails" rows={2} defaultValue={landlord.bankDetails} placeholder="Sort code: 00-00-00, Account: 12345678" />
            </Field>
          </div>
        </Card>

        <Card
          title={t.settings.smtpSection}
          actions={
            <Badge color={emailReady ? "green" : "amber"}>
              {emailInfo.provider === "ses" ? "AWS SES Active" : emailReady ? "SMTP Ready" : "Not configured"}
            </Badge>
          }
        >
          <p className="mb-3 text-xs text-zinc-500">
            Used when AWS SES is not enabled via environment variables.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t.settings.smtpHost}>
              <TextInput name="smtpHost" defaultValue={smtp.host} placeholder="smtp.gmail.com / email-smtp.eu-west-2.amazonaws.com" />
            </Field>
            <Field label={t.settings.smtpPort}>
              <TextInput name="smtpPort" type="number" defaultValue={smtp.port || 587} />
            </Field>
            <Field label={t.settings.smtpUser}>
              <TextInput name="smtpUser" defaultValue={smtp.user} placeholder="user@example.com" />
            </Field>
            <Field label={t.settings.smtpPass}>
              <TextInput name="smtpPass" type="password" placeholder={smtp.pass ? "•••••••• (leave blank to keep)" : ""} />
            </Field>
            <Field label={t.settings.smtpFrom}>
              <TextInput name="smtpFrom" defaultValue={smtp.from} placeholder="GreenTree <noreply@example.com>" />
            </Field>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
                <input type="checkbox" name="smtpSecure" defaultChecked={smtp.secure} className="accent-emerald-700" />
                {t.settings.smtpSecure}
              </label>
            </div>
          </div>
        </Card>

        <Card title={t.settings.reminderSection}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
              <input type="checkbox" name="remindersEnabled" defaultChecked={reminders.enabled} className="accent-emerald-700" />
              {t.settings.remindersEnabled}
            </label>
            <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
              <input type="checkbox" name="rentOverdueEnabled" defaultChecked={reminders.rentOverdueEnabled} className="accent-emerald-700" />
              {t.settings.rentOverdueEnabled}
            </label>
            <Field label={t.settings.rentDueDays}>
              <TextInput name="rentDueDaysBefore" type="number" min={0} max={60} defaultValue={reminders.rentDueDaysBefore} />
            </Field>
            <Field label={t.settings.docExpiryDays}>
              <TextInput name="docExpiryDaysBefore" type="number" min={1} max={180} defaultValue={reminders.docExpiryDaysBefore} />
            </Field>
            <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
              <input type="checkbox" name="ccLandlord" defaultChecked={reminders.ccLandlord} className="accent-emerald-700" />
              {t.settings.ccLandlord}
            </label>
          </div>
        </Card>

        <Card title={t.settings.apiSection}>
          <Field label={t.settings.apiKey}>
            <TextInput
              name="apiKey"
              type="password"
              placeholder={apiKey ? "•••••••• (leave blank to keep existing key)" : "Optional secret token"}
            />
          </Field>
          {apiKey && (
            <label className="mt-2 flex items-center gap-2 text-xs text-zinc-500">
              <input type="checkbox" name="clearApiKey" className="accent-red-600" />
              Remove saved API key
            </label>
          )}
          <p className="mt-2 text-xs text-zinc-500">{t.settings.apiKeyHint}</p>
        </Card>

        <div>
          <PrimaryButton>{t.common.save}</PrimaryButton>
        </div>
      </form>
    </div>
  );
}
