"use server";

import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addDays, addMonths, getUploadDir, newId, paymentsForTenancy, readDB, today, writeDB } from "./db";
import { generateSchedule } from "./rent";
import { runDueReminders, sendMoveInPackEmail, sendTestEmail } from "./reminders";
import type {
  DB,
  DocType,
  ExpenseCategory,
  InspectionRoom,
  InspectionType,
  MaintenanceCategory,
  MaintenancePriority,
  MaintenanceStatus,
  ReferencingStatus,
  RoomCondition,
  Tenancy,
} from "./types";
import type { Locale } from "./i18n";

function refresh() {
  revalidatePath("/", "layout");
}

function str(fd: FormData, key: string): string {
  return (fd.get(key) as string | null)?.trim() ?? "";
}

function num(fd: FormData, key: string): number {
  const n = parseFloat(str(fd, key));
  return Number.isFinite(n) ? n : 0;
}

export async function setLocale(locale: Locale) {
  const store = await cookies();
  store.set("lang", locale, { path: "/", maxAge: 60 * 60 * 24 * 365 });
}

// ---------- Properties ----------

export async function createProperty(fd: FormData) {
  const db = readDB();
  const id = newId();
  db.properties.push({
    id,
    name: str(fd, "name"),
    addressLine1: str(fd, "addressLine1"),
    addressLine2: str(fd, "addressLine2") || undefined,
    city: str(fd, "city"),
    postcode: str(fd, "postcode"),
    propertyType: (str(fd, "propertyType") || "house") as DB["properties"][0]["propertyType"],
    bedrooms: num(fd, "bedrooms"),
    hasGas: fd.get("hasGas") === "on",
    licenceRequired: fd.get("licenceRequired") === "on",
    purchasePrice: num(fd, "purchasePrice") || undefined,
    currentValue: num(fd, "currentValue") || undefined,
    notes: str(fd, "notes") || undefined,
    createdAt: today(),
  });
  writeDB(db);
  refresh();
  redirect(`/properties/${id}`);
}

export async function updateProperty(fd: FormData) {
  const db = readDB();
  const p = db.properties.find((x) => x.id === str(fd, "id"));
  if (!p) return;
  p.name = str(fd, "name");
  p.addressLine1 = str(fd, "addressLine1");
  p.addressLine2 = str(fd, "addressLine2") || undefined;
  p.city = str(fd, "city");
  p.postcode = str(fd, "postcode");
  p.propertyType = (str(fd, "propertyType") || "house") as typeof p.propertyType;
  p.bedrooms = num(fd, "bedrooms");
  p.hasGas = fd.get("hasGas") === "on";
  p.licenceRequired = fd.get("licenceRequired") === "on";
  p.purchasePrice = num(fd, "purchasePrice") || undefined;
  p.currentValue = num(fd, "currentValue") || undefined;
  p.notes = str(fd, "notes") || undefined;
  writeDB(db);
  refresh();
  redirect(`/properties/${p.id}`);
}

export async function deleteProperty(fd: FormData) {
  const db = readDB();
  const id = str(fd, "id");
  const tenancyIds = db.tenancies.filter((t) => t.propertyId === id).map((t) => t.id);
  db.properties = db.properties.filter((p) => p.id !== id);
  db.tenancies = db.tenancies.filter((t) => t.propertyId !== id);
  db.rentPayments = db.rentPayments.filter((r) => !tenancyIds.includes(r.tenancyId));
  for (const d of db.documents.filter((d) => d.propertyId === id)) {
    deleteUpload(d.fileName);
  }
  db.documents = db.documents.filter((d) => d.propertyId !== id);
  writeDB(db);
  refresh();
  redirect("/properties");
}

// ---------- Tenants ----------

export async function createTenant(fd: FormData) {
  const db = readDB();
  db.tenants.push({
    id: newId(),
    name: str(fd, "name"),
    email: str(fd, "email") || undefined,
    phone: str(fd, "phone") || undefined,
    referencingStatus: (str(fd, "referencingStatus") || "not_started") as ReferencingStatus,
    creditCheckPassed: fd.get("creditCheckPassed") === "on",
    affordabilityPassed: fd.get("affordabilityPassed") === "on",
    previousLandlordRef: fd.get("previousLandlordRef") === "on",
    guarantorName: str(fd, "guarantorName") || undefined,
    guarantorContact: str(fd, "guarantorContact") || undefined,
    notes: str(fd, "notes") || undefined,
    createdAt: today(),
  });
  writeDB(db);
  refresh();
  redirect("/tenants");
}

export async function updateTenant(fd: FormData) {
  const db = readDB();
  const t = db.tenants.find((x) => x.id === str(fd, "id"));
  if (!t) return;
  t.name = str(fd, "name");
  t.email = str(fd, "email") || undefined;
  t.phone = str(fd, "phone") || undefined;
  t.referencingStatus = (str(fd, "referencingStatus") || "not_started") as ReferencingStatus;
  t.creditCheckPassed = fd.get("creditCheckPassed") === "on";
  t.affordabilityPassed = fd.get("affordabilityPassed") === "on";
  t.previousLandlordRef = fd.get("previousLandlordRef") === "on";
  t.guarantorName = str(fd, "guarantorName") || undefined;
  t.guarantorContact = str(fd, "guarantorContact") || undefined;
  t.notes = str(fd, "notes") || undefined;
  writeDB(db);
  refresh();
  redirect("/tenants");
}

export async function deleteTenant(fd: FormData) {
  const db = readDB();
  const id = str(fd, "id");
  db.tenants = db.tenants.filter((t) => t.id !== id);
  for (const ten of db.tenancies) {
    ten.tenantIds = ten.tenantIds.filter((x) => x !== id);
  }
  writeDB(db);
  refresh();
  redirect("/tenants");
}

// ---------- Tenancies ----------

export async function createTenancy(fd: FormData) {
  const db = readDB();
  const id = newId();
  const startDate = str(fd, "startDate");
  const tenancy: Tenancy = {
    id,
    propertyId: str(fd, "propertyId"),
    tenantIds: fd.getAll("tenantIds").map(String),
    startDate,
    endDate: str(fd, "endDate") || undefined,
    rentAmount: num(fd, "rentAmount"),
    rentFrequency: str(fd, "rentFrequency") === "weekly" ? "weekly" : "monthly",
    depositAmount: num(fd, "depositAmount") || undefined,
    depositReceivedDate: str(fd, "depositReceivedDate") || undefined,
    holdingDepositAmount: num(fd, "holdingDepositAmount") || undefined,
    holdingDepositPaidDate: str(fd, "holdingDepositPaidDate") || undefined,
    depositScheme: (str(fd, "depositScheme") || "none") as Tenancy["depositScheme"],
    depositProtectedDate: str(fd, "depositProtectedDate") || undefined,
    howToRentGiven: fd.get("howToRentGiven") === "on",
    rightToRentChecked: fd.get("rightToRentChecked") === "on",
    breakClauseMonths: num(fd, "breakClauseMonths") || undefined,
    petsAllowed: fd.get("petsAllowed") === "on",
    billsIncluded: fd.get("billsIncluded") === "on",
    customClauses: str(fd, "customClauses") || undefined,
    landlordSignedDate: str(fd, "landlordSignedDate") || undefined,
    tenantSignedDate: str(fd, "tenantSignedDate") || undefined,
    status: startDate > today() ? "upcoming" : "active",
    notes: str(fd, "notes") || undefined,
    createdAt: today(),
  };
  db.tenancies.push(tenancy);
  db.rentPayments.push(...generateSchedule(tenancy, startDate));
  writeDB(db);
  refresh();
  redirect(`/tenancies/${id}`);
}

export async function updateTenancy(fd: FormData) {
  const db = readDB();
  const id = str(fd, "id");
  const t = db.tenancies.find((x) => x.id === id);
  if (!t) return;
  t.tenantIds = fd.getAll("tenantIds").map(String);
  t.startDate = str(fd, "startDate") || t.startDate;
  t.endDate = str(fd, "endDate") || undefined;
  t.rentAmount = num(fd, "rentAmount") || t.rentAmount;
  t.rentFrequency = str(fd, "rentFrequency") === "weekly" ? "weekly" : "monthly";
  t.depositAmount = num(fd, "depositAmount") || undefined;
  t.depositReceivedDate = str(fd, "depositReceivedDate") || undefined;
  t.holdingDepositAmount = num(fd, "holdingDepositAmount") || undefined;
  t.holdingDepositPaidDate = str(fd, "holdingDepositPaidDate") || undefined;
  t.depositScheme = (str(fd, "depositScheme") || "none") as Tenancy["depositScheme"];
  t.depositProtectedDate = str(fd, "depositProtectedDate") || undefined;
  t.howToRentGiven = fd.get("howToRentGiven") === "on";
  t.rightToRentChecked = fd.get("rightToRentChecked") === "on";
  t.breakClauseMonths = num(fd, "breakClauseMonths") || undefined;
  t.petsAllowed = fd.get("petsAllowed") === "on";
  t.billsIncluded = fd.get("billsIncluded") === "on";
  t.customClauses = str(fd, "customClauses") || undefined;
  t.landlordSignedDate = str(fd, "landlordSignedDate") || undefined;
  t.tenantSignedDate = str(fd, "tenantSignedDate") || undefined;
  t.notes = str(fd, "notes") || undefined;
  writeDB(db);
  refresh();
  redirect(`/tenancies/${t.id}`);
}

export async function endTenancy(fd: FormData) {
  const db = readDB();
  const t = db.tenancies.find((x) => x.id === str(fd, "id"));
  if (!t) return;
  t.status = "ended";
  t.endDate = str(fd, "endDate") || today();
  const lastDue = t.endDate;
  db.rentPayments = db.rentPayments.filter((p) => !(p.tenancyId === t.id && !p.paidDate && p.dueDate > lastDue));
  writeDB(db);
  refresh();
  redirect(`/tenancies/${t.id}`);
}

// ---------- Rent ----------

export async function markRentPaid(fd: FormData) {
  const db = readDB();
  const p = db.rentPayments.find((x) => x.id === str(fd, "id"));
  if (!p) return;
  p.paidDate = str(fd, "paidDate") || today();
  p.paidAmount = num(fd, "paidAmount") || p.amount;
  p.method = str(fd, "method") || undefined;
  p.notes = str(fd, "notes") || undefined;
  writeDB(db);
  refresh();
}

export async function unmarkRentPaid(fd: FormData) {
  const db = readDB();
  const p = db.rentPayments.find((x) => x.id === str(fd, "id"));
  if (!p) return;
  delete p.paidDate;
  delete p.paidAmount;
  delete p.method;
  writeDB(db);
  refresh();
}

export async function extendSchedule(fd: FormData) {
  const db = readDB();
  const t = db.tenancies.find((x) => x.id === str(fd, "id"));
  if (!t || t.status === "ended") return;
  const existing = paymentsForTenancy(db, t.id);
  const last = existing[existing.length - 1];
  const from = !last
    ? t.startDate
    : t.rentFrequency === "monthly"
      ? addMonths(last.dueDate, 1)
      : addDays(last.dueDate, 7);
  db.rentPayments.push(...generateSchedule(t, from));
  writeDB(db);
  refresh();
}

// ---------- Documents ----------

function deleteUpload(fileName?: string) {
  if (!fileName) return;
  const safe = path.basename(fileName);
  try {
    fs.unlinkSync(path.join(getUploadDir(), safe));
  } catch {
    // already gone
  }
}

export async function createDocument(fd: FormData) {
  const db = readDB();
  let fileName: string | undefined;
  const file = fd.get("file");
  if (file instanceof File && file.size > 0) {
    const uploadDir = getUploadDir();
    fs.mkdirSync(uploadDir, { recursive: true });
    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    fileName = `${newId()}-${safe}`;
    const buf = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(path.join(uploadDir, fileName), buf);
  }
  db.documents.push({
    id: newId(),
    propertyId: str(fd, "propertyId"),
    tenancyId: str(fd, "tenancyId") || undefined,
    type: (str(fd, "type") || "other") as DocType,
    name: str(fd, "name"),
    issueDate: str(fd, "issueDate") || undefined,
    expiryDate: str(fd, "expiryDate") || undefined,
    fileName,
    notes: str(fd, "notes") || undefined,
    createdAt: today(),
  });
  writeDB(db);
  refresh();
  redirect(str(fd, "propertyId") ? `/properties/${str(fd, "propertyId")}` : "/documents");
}

export async function deleteDocument(fd: FormData) {
  const db = readDB();
  const id = str(fd, "id");
  const doc = db.documents.find((d) => d.id === id);
  if (doc) deleteUpload(doc.fileName);
  db.documents = db.documents.filter((d) => d.id !== id);
  writeDB(db);
  refresh();
}

// ---------- Settings & Reminders ----------

export async function updateSettings(fd: FormData) {
  const db = readDB();
  db.settings.landlord = {
    name: str(fd, "landlordName") || "GreenTree Properties",
    company: str(fd, "company") || "",
    address: str(fd, "address") || "",
    email: str(fd, "email") || "",
    phone: str(fd, "phone") || "",
    bankDetails: str(fd, "bankDetails") || "",
  };
  const newPass = str(fd, "smtpPass");
  db.settings.smtp = {
    host: str(fd, "smtpHost"),
    port: num(fd, "smtpPort") || 587,
    secure: fd.get("smtpSecure") === "on",
    user: str(fd, "smtpUser"),
    pass: newPass === "" ? db.settings.smtp.pass : newPass,
    from: str(fd, "smtpFrom"),
  };
  db.settings.reminders = {
    enabled: fd.get("remindersEnabled") === "on",
    rentDueDaysBefore: Math.max(0, num(fd, "rentDueDaysBefore") || 5),
    rentOverdueEnabled: fd.get("rentOverdueEnabled") === "on",
    docExpiryDaysBefore: Math.max(1, num(fd, "docExpiryDaysBefore") || 60),
    ccLandlord: fd.get("ccLandlord") === "on",
  };
  db.settings.apiKey = str(fd, "apiKey");
  writeDB(db);
  refresh();
  redirect("/settings?saved=1");
}

export async function sendAllRemindersAction() {
  const db = readDB();
  await runDueReminders(db, { force: false });
  refresh();
}

export async function sendSingleReminderAction(fd: FormData) {
  const db = readDB();
  const id = str(fd, "id");
  if (!id) return;
  await runDueReminders(db, { force: true, ids: [id] });
  refresh();
}

export async function sendTestEmailAction(fd: FormData) {
  const db = readDB();
  const recipient = str(fd, "recipient") || db.settings.landlord.email || "";
  if (!recipient) return;
  await sendTestEmail(db, recipient);
  refresh();
}

export async function sendMoveInPackAction(fd: FormData) {
  const db = readDB();
  const tenancyId = str(fd, "tenancyId");
  if (!tenancyId) return;
  await sendMoveInPackEmail(db, tenancyId);
  refresh();
}

export async function renewOrReviewTenancyAction(fd: FormData) {
  const db = readDB();
  const id = str(fd, "id");
  const t = db.tenancies.find((x) => x.id === id);
  if (!t) return;
  const mode = (str(fd, "mode") || "renew") as "renew" | "periodic" | "section13";
  const newEndDate = str(fd, "newEndDate");
  const newRent = num(fd, "newRent") || t.rentAmount;
  const effectiveDate = str(fd, "effectiveDate") || today();
  const notes = str(fd, "notes") || undefined;

  if (mode === "periodic") {
    t.isPeriodic = true;
    t.endDate = undefined;
  } else if (mode === "renew" && newEndDate) {
    t.isPeriodic = false;
    t.endDate = newEndDate;
    t.status = "active";
  }

  if (newRent !== t.rentAmount) {
    t.rentReviews = t.rentReviews ?? [];
    t.rentReviews.push({
      id: newId(),
      previousRent: t.rentAmount,
      newRent,
      effectiveDate,
      noticeServedDate: today(),
      method: mode === "section13" ? "section13" : mode === "renew" ? "renewal" : "agreement",
      notes,
    });
    t.rentAmount = newRent;
    for (const p of db.rentPayments) {
      if (p.tenancyId === t.id && !p.paidDate && p.dueDate >= effectiveDate) {
        p.amount = newRent;
      }
    }
  }

  if (mode === "renew" || mode === "periodic") {
    const existing = db.rentPayments.filter((p) => p.tenancyId === t.id);
    const lastDue = existing.map((p) => p.dueDate).sort().at(-1);
    const startFrom = lastDue && lastDue > effectiveDate ? lastDue : effectiveDate;
    const extra = generateSchedule(t, startFrom, 12).filter(
      (s) => !existing.some((e) => e.dueDate === s.dueDate)
    );
    db.rentPayments.push(...extra);
  }

  writeDB(db);
  refresh();
}

// ---------- Maintenance ----------

export async function createMaintenanceTicket(fd: FormData) {
  const db = readDB();
  db.maintenanceTickets.push({
    id: newId(),
    propertyId: str(fd, "propertyId"),
    tenancyId: str(fd, "tenancyId") || undefined,
    title: str(fd, "title"),
    description: str(fd, "description") || undefined,
    category: (str(fd, "category") || "other") as MaintenanceCategory,
    priority: (str(fd, "priority") || "medium") as MaintenancePriority,
    status: "open",
    contractorName: str(fd, "contractorName") || undefined,
    contractorPhone: str(fd, "contractorPhone") || undefined,
    estimatedCost: num(fd, "estimatedCost") || undefined,
    reportedDate: str(fd, "reportedDate") || today(),
  });
  writeDB(db);
  refresh();
}

export async function updateMaintenanceTicketStatus(fd: FormData) {
  const db = readDB();
  const ticket = db.maintenanceTickets.find((t) => t.id === str(fd, "id"));
  if (!ticket) return;
  const nextStatus = (str(fd, "status") || ticket.status) as MaintenanceStatus;
  ticket.status = nextStatus;
  const actualCost = num(fd, "actualCost");
  if (actualCost > 0) ticket.actualCost = actualCost;
  const contractorName = str(fd, "contractorName");
  if (contractorName) ticket.contractorName = contractorName;
  if (nextStatus === "resolved") {
    ticket.resolvedDate = today();
    if (fd.get("recordExpense") === "on" && (ticket.actualCost ?? 0) > 0 && !ticket.linkedExpenseId) {
      const expId = newId();
      db.expenses.push({
        id: expId,
        propertyId: ticket.propertyId,
        tenancyId: ticket.tenancyId,
        date: ticket.resolvedDate,
        category: "repairs",
        description: `Maintenance: ${ticket.title}`,
        amount: ticket.actualCost!,
        vendor: ticket.contractorName,
        allowableForTax: true,
      });
      ticket.linkedExpenseId = expId;
    }
  }
  writeDB(db);
  refresh();
}

export async function deleteMaintenanceTicket(fd: FormData) {
  const db = readDB();
  db.maintenanceTickets = db.maintenanceTickets.filter((t) => t.id !== str(fd, "id"));
  writeDB(db);
  refresh();
}

// ---------- Expenses ----------

export async function createExpense(fd: FormData) {
  const db = readDB();
  const amount = num(fd, "amount");
  if (amount <= 0) return;
  db.expenses.push({
    id: newId(),
    propertyId: str(fd, "propertyId"),
    date: str(fd, "date") || today(),
    category: (str(fd, "category") || "other") as ExpenseCategory,
    description: str(fd, "description"),
    amount,
    vendor: str(fd, "vendor") || undefined,
    allowableForTax: fd.get("allowableForTax") === "on",
    receiptRef: str(fd, "receiptRef") || undefined,
  });
  writeDB(db);
  refresh();
}

export async function deleteExpense(fd: FormData) {
  const db = readDB();
  db.expenses = db.expenses.filter((e) => e.id !== str(fd, "id"));
  writeDB(db);
  refresh();
}

// ---------- Inspections ----------

export async function createInspection(fd: FormData) {
  const db = readDB();
  const roomLines = str(fd, "roomsText")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const rooms: InspectionRoom[] = roomLines.map((line) => {
    const [room, condRaw, ...rest] = line.split("|").map((s) => s.trim());
    const cond = (["excellent", "good", "fair", "poor"].includes((condRaw ?? "").toLowerCase())
      ? condRaw.toLowerCase()
      : "good") as RoomCondition;
    return { room: room || "Room", condition: cond, notes: rest.join(" | ") || undefined };
  });

  db.inspections.push({
    id: newId(),
    propertyId: str(fd, "propertyId"),
    tenancyId: str(fd, "tenancyId") || undefined,
    type: (str(fd, "type") || "check_in") as InspectionType,
    date: str(fd, "date") || today(),
    inspector: str(fd, "inspector") || undefined,
    gasMeter: str(fd, "gasMeter") || undefined,
    electricMeter: str(fd, "electricMeter") || undefined,
    waterMeter: str(fd, "waterMeter") || undefined,
    keysHandedOver: str(fd, "keysHandedOver") || undefined,
    rooms,
    overallNotes: str(fd, "overallNotes") || undefined,
    createdAt: today(),
  });
  writeDB(db);
  refresh();
}

export async function deleteInspection(fd: FormData) {
  const db = readDB();
  db.inspections = db.inspections.filter((i) => i.id !== str(fd, "id"));
  writeDB(db);
  refresh();
}
