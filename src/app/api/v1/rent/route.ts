import { apiJson, apiOptions, requireAuth } from "@/lib/api";
import { getProperty, outstandingAmount, readDB } from "@/lib/db";
import { paymentStatus, type RentStatus } from "@/lib/rent";

export const dynamic = "force-dynamic";

const order: Record<RentStatus, number> = { overdue: 0, partial: 1, due: 2, upcoming: 3, paid: 4 };

export function OPTIONS() {
  return apiOptions();
}

export function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const url = new URL(req.url);
  const statusFilter = url.searchParams.get("status");
  const propertyFilter = url.searchParams.get("propertyId");
  const tenancyFilter = url.searchParams.get("tenancyId");

  let payments = db.rentPayments.map((p) => {
    const tenancy = db.tenancies.find((x) => x.id === p.tenancyId);
    const property = tenancy ? getProperty(db, tenancy.propertyId) : undefined;
    const status = paymentStatus(p);
    return {
      ...p,
      status,
      outstanding: outstandingAmount(p),
      propertyId: property?.id ?? null,
      propertyName: property?.name ?? "—",
    };
  });

  if (statusFilter && statusFilter !== "all") {
    payments = payments.filter((p) => p.status === statusFilter);
  }
  if (propertyFilter) {
    payments = payments.filter((p) => p.propertyId === propertyFilter);
  }
  if (tenancyFilter) {
    payments = payments.filter((p) => p.tenancyId === tenancyFilter);
  }

  payments.sort((a, b) => order[a.status] - order[b.status] || a.dueDate.localeCompare(b.dueDate));

  const totalOutstanding = Number(payments.reduce((s, r) => s + r.outstanding, 0).toFixed(2));
  const totalCollected = Number(payments.reduce((s, r) => s + (r.paidDate ? (r.paidAmount ?? r.amount) : 0), 0).toFixed(2));

  return apiJson({ payments, summary: { totalOutstanding, totalCollected, count: payments.length } });
}
