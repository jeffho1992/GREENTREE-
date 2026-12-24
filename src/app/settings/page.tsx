import { Card, Checkbox, Field, PrimaryButton, TextArea, TextInput } from "@/components/ui";
import { updateSettings } from "@/lib/actions";
import { readDB } from "@/lib/db";
import { getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const t = await getT();
  const db = readDB();
  const sp = await searchParams;
  const { landlord, smtp, reminders, apiKey } = db.settings;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t.settings.title}</h1>

      {sp.saved === "1" && (
        <div className="rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800 dark:border-green-800 dark:bg-green-950/40 dark:text-green-300">
          {t.settings.saved}
        </div>
      )}

      <form action={updateSettings} className="flex max-w-2xl flex-col gap-6">
        <Card title={t.settings.landlordSection}>
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t.settings.landlordName}>
                <TextInput name="landlordName" defaultValue={landlord.name} />
              </Field>
              <Field label={t.settings.company}>
                <TextInput name="company" defaultValue={landlord.company ?? ""} />
              </Field>
            </div>
            <Field label={t.settings.address}>
              <TextInput name="address" defaultValue={landlord.address ?? ""} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t.settings.email}>
                <TextInput name="email" type="email" defaultValue={landlord.email ?? ""} />
              </Field>
              <Field label={t.settings.phone}>
                <TextInput name="phone" defaultValue={landlord.phone ?? ""} />
              </Field>
            </div>
            <Field label={t.settings.bankDetails}>
              <TextArea name="bankDetails" defaultValue={landlord.bankDetails ?? ""} placeholder="Account Name, Sort Code, Account Number" />
            </Field>
          </div>
        </Card>

        <Card title={t.settings.smtpSection}>
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Field label={t.settings.smtpHost}>
                  <TextInput name="smtpHost" defaultValue={smtp.host} placeholder="smtp.gmail.com" />
                </Field>
              </div>
              <Field label={t.settings.smtpPort}>
                <TextInput name="smtpPort" type="number" defaultValue={smtp.port || 587} />
              </Field>
            </div>
            <Checkbox name="smtpSecure" label={t.settings.smtpSecure} defaultChecked={smtp.secure} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t.settings.smtpUser}>
                <TextInput name="smtpUser" defaultValue={smtp.user} />
              </Field>
              <Field label={t.settings.smtpPass}>
                <TextInput
                  name="smtpPass"
                  type="password"
                  placeholder={smtp.pass ? "•••••••• (leave blank to keep)" : ""}
                />
              </Field>
            </div>
            <Field label={t.settings.smtpFrom}>
              <TextInput name="smtpFrom" defaultValue={smtp.from} placeholder="GreenTree PMS <noreply@example.com>" />
            </Field>
          </div>
        </Card>

        <Card title={t.settings.reminderSection}>
          <div className="flex flex-col gap-4">
            <Checkbox name="remindersEnabled" label={t.settings.remindersEnabled} defaultChecked={reminders.enabled} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t.settings.rentDueDays}>
                <TextInput name="rentDueDaysBefore" type="number" min={0} max={30} defaultValue={reminders.rentDueDaysBefore} />
              </Field>
              <Field label={t.settings.docExpiryDays}>
                <TextInput name="docExpiryDaysBefore" type="number" min={1} max={180} defaultValue={reminders.docExpiryDaysBefore} />
              </Field>
            </div>
            <Checkbox name="rentOverdueEnabled" label={t.settings.rentOverdueEnabled} defaultChecked={reminders.rentOverdueEnabled} />
            <Checkbox name="ccLandlord" label={t.settings.ccLandlord} defaultChecked={reminders.ccLandlord} />
          </div>
        </Card>

        <Card title={t.settings.apiSection}>
          <Field label={t.settings.apiKey} hint={t.settings.apiKeyHint}>
            <TextInput name="apiKey" defaultValue={apiKey ?? ""} placeholder="Optional secret token" />
          </Field>
        </Card>

        <div>
          <PrimaryButton>{t.common.save}</PrimaryButton>
        </div>
      </form>
    </div>
  );
}
