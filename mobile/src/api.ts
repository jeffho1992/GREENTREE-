export interface ConnectionConfig {
  baseUrl: string;
  apiKey: string;
  lang: "en" | "zh";
}

const STORAGE_KEY = "greentree_mobile_config_v1";

export function loadConfig(): ConnectionConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ConnectionConfig>;
      return {
        baseUrl: parsed.baseUrl ?? defaultBaseUrl(),
        apiKey: parsed.apiKey ?? "",
        lang: parsed.lang === "zh" ? "zh" : "en",
      };
    }
  } catch {
    // ignore
  }
  return { baseUrl: defaultBaseUrl(), apiKey: "", lang: "zh" };
}

function defaultBaseUrl(): string {
  if (typeof window !== "undefined" && window.location.protocol.startsWith("http")) {
    return window.location.origin;
  }
  return "http://10.0.2.2:3000";
}

export function saveConfig(cfg: ConnectionConfig): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
}

export class GreenTreeClient {
  cfg: ConnectionConfig;

  constructor(cfg: ConnectionConfig) {
    this.cfg = cfg;
  }

  private url(path: string): string {
    const base = this.cfg.baseUrl.replace(/\/+$/, "");
    return `${base}${path}`;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (this.cfg.apiKey.trim()) {
      h.Authorization = `Bearer ${this.cfg.apiKey.trim()}`;
    }
    return h;
  }

  async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(this.url(path), {
      ...init,
      headers: { ...this.headers(), ...(init?.headers ?? {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `HTTP ${res.status}`);
    }
    return data as T;
  }

  health() {
    return this.request<{ ok: boolean; service: string; version: string }>("/api/v1/health");
  }

  dashboard() {
    return this.request<DashboardRes>(`/api/v1/dashboard?lang=${this.cfg.lang}`);
  }

  properties() {
    return this.request<{ properties: PropertyItem[] }>("/api/v1/properties");
  }

  propertyDetail(id: string) {
    return this.request<PropertyDetailRes>(`/api/v1/properties/${id}?lang=${this.cfg.lang}`);
  }

  createProperty(body: {
    name: string;
    addressLine1: string;
    city: string;
    postcode: string;
    propertyType: string;
    bedrooms: number;
    hasGas: boolean;
  }) {
    return this.request<{ property: PropertyItem }>("/api/v1/properties", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  tenancies() {
    return this.request<{ tenancies: TenancyItem[] }>("/api/v1/tenancies");
  }

  sendMoveInPack(tenancyId: string) {
    return this.request<{ log: ReminderLogItem }>(`/api/v1/tenancies/${tenancyId}/move-in-pack`, {
      method: "POST",
    });
  }

  rent(status = "all") {
    return this.request<RentRes>(`/api/v1/rent?status=${encodeURIComponent(status)}`);
  }

  markRentPaid(id: string, body: { paidAmount?: number; method?: string; unmark?: boolean }) {
    return this.request(`/api/v1/rent/${id}/pay`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  reminders() {
    return this.request<RemindersRes>("/api/v1/reminders");
  }

  runReminders(opts?: { ids?: string[]; force?: boolean }) {
    return this.request<{ sent: number; failed: number; skipped: number }>("/api/v1/reminders", {
      method: "POST",
      body: JSON.stringify({ action: "run", ...opts }),
    });
  }

  sendTestEmail(recipient: string) {
    return this.request<{ log: ReminderLogItem }>("/api/v1/reminders", {
      method: "POST",
      body: JSON.stringify({ action: "test", recipient }),
    });
  }

  maintenance() {
    return this.request<{ tickets: MaintenanceTicketItem[] }>("/api/v1/maintenance");
  }

  createMaintenance(body: {
    propertyId: string;
    title: string;
    priority?: string;
    category?: string;
    contractorName?: string;
    estimatedCost?: number;
  }) {
    return this.request<{ ticket: MaintenanceTicketItem }>("/api/v1/maintenance", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  resolveMaintenance(id: string, opts?: { actualCost?: number; recordExpense?: boolean }) {
    return this.request<{ ticket: MaintenanceTicketItem }>(`/api/v1/maintenance/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "resolved", ...opts }),
    });
  }

  expenses() {
    return this.request<{ expenses: ExpenseItem[] }>("/api/v1/expenses");
  }

  createExpense(body: {
    propertyId: string;
    date: string;
    category: string;
    description: string;
    amount: number;
    vendor?: string;
    allowableForTax?: boolean;
  }) {
    return this.request<{ expense: ExpenseItem }>("/api/v1/expenses", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  deleteExpense(id: string) {
    return this.request(`/api/v1/expenses/${id}`, { method: "DELETE" });
  }

  taxSummary(taxYearStart?: number) {
    const q = taxYearStart ? `?taxYearStart=${taxYearStart}` : "";
    return this.request<{ summary: TaxSummaryItem }>(`/api/v1/finance/tax-summary${q}`);
  }

  inspections() {
    return this.request<{ inspections: InspectionItem[] }>("/api/v1/inspections");
  }

  createInspection(body: {
    propertyId: string;
    type: "check_in" | "routine" | "check_out";
    date?: string;
    gasMeter?: string;
    electricMeter?: string;
    waterMeter?: string;
    keysHandedOver?: string;
    overallNotes?: string;
  }) {
    return this.request<{ inspection: InspectionItem }>("/api/v1/inspections", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  analytics() {
    return this.request<AnalyticsRes>("/api/v1/analytics");
  }

  pdfUrl(
    kind:
      | "tenancy-agreement"
      | "rent-statement"
      | "portfolio-summary"
      | "section13"
      | "tax-summary"
      | "inspection"
      | "finance-report"
      | "data-report"
      | "data-export",
    params?: Record<string, string>
  ): string {
    const qs = new URLSearchParams(params ?? {});
    if (this.cfg.apiKey.trim()) qs.set("apiKey", this.cfg.apiKey.trim());
    const q = qs.toString();
    return this.url(`/api/v1/reports/${kind}${q ? `?${q}` : ""}`);
  }
}

export interface DashboardRes {
  stats: {
    totalProperties: number;
    totalTenants: number;
    activeTenancies: number;
    monthlyRent: number;
    overdueCount: number;
    overdueAmount: number;
    expiringDocsCount: number;
    complianceIssuesCount: number;
    openMaintenanceCount?: number;
    depositWarningsCount?: number;
    taxYearNetProfit?: number;
  };
  overdueRent: RentPaymentItem[];
  dueSoonRent: RentPaymentItem[];
  expiringDocs: Array<{ id: string; name: string; propertyName: string; expiryDate: string; daysUntilExpiry: number }>;
  complianceIssues: Array<{ propertyId: string; propertyName: string; badCount: number }>;
  openMaintenance?: MaintenanceTicketItem[];
}

export interface MaintenanceTicketItem {
  id: string;
  propertyId: string;
  propertyName?: string;
  title: string;
  category: string;
  priority: string;
  status: string;
  reportedDate: string;
  contractorName?: string;
  estimatedCost?: number;
  actualCost?: number;
}

export interface ExpenseItem {
  id: string;
  propertyId: string;
  propertyName?: string;
  date: string;
  category: string;
  description: string;
  amount: number;
  vendor?: string;
  allowableForTax: boolean;
}

export interface TaxSummaryItem {
  label: string;
  from: string;
  to: string;
  totalRentCollected: number;
  totalExpenses: number;
  totalAllowableExpenses: number;
  netTaxableProfit: number;
}

export interface InspectionItem {
  id: string;
  propertyId: string;
  propertyName?: string;
  type: "check_in" | "routine" | "check_out";
  date: string;
  gasMeter?: string;
  electricMeter?: string;
  waterMeter?: string;
  keysHandedOver?: string;
  overallNotes?: string;
}

export interface PropertyItem {
  id: string;
  name: string;
  addressLine1: string;
  city: string;
  postcode: string;
  propertyType: string;
  bedrooms: number;
  hasGas: boolean;
  activeTenancyId: string | null;
  activeRentAmount: number | null;
  activeRentFrequency: string | null;
  complianceIssues: number;
}

export interface PropertyDetailRes {
  property: PropertyItem;
  tenancies: Array<{ id: string; startDate: string; endDate?: string; rentAmount: number; rentFrequency: string; status: string }>;
  documents: Array<{ id: string; name: string; type: string; expiryDate?: string }>;
  compliance: Array<{ key: string; label: string; status: string; detail?: string }>;
}

export interface TenancyItem {
  id: string;
  propertyId: string;
  propertyName: string;
  tenantNames: string[];
  startDate: string;
  endDate?: string;
  rentAmount: number;
  rentFrequency: string;
  status: string;
}

export interface RentPaymentItem {
  id: string;
  tenancyId: string;
  propertyName: string;
  dueDate: string;
  amount: number;
  paidDate?: string;
  paidAmount?: number;
  method?: string;
  status: "paid" | "partial" | "overdue" | "due" | "upcoming";
  outstanding: number;
}

export interface RentRes {
  payments: RentPaymentItem[];
  summary: { totalOutstanding: number; totalCollected: number; count: number };
}

export interface ReminderCandidateItem {
  id: string;
  type: string;
  propertyName: string;
  recipient: string;
  subject: string;
  dueDate: string;
  daysDelta: number;
  alreadySentRecently: boolean;
}

export interface ReminderLogItem {
  id: string;
  type: string;
  recipient: string;
  subject: string;
  status: "sent" | "failed";
  error?: string;
  sentAt: string;
}

export interface RemindersRes {
  smtpConfigured: boolean;
  remindersEnabled: boolean;
  pending: ReminderCandidateItem[];
  logs: ReminderLogItem[];
}

export interface AnalyticsRes {
  financeReport: {
    from: string;
    to: string;
    totals: {
      rentBilled: number;
      rentCollected: number;
      collectionRatePct: number;
      arrears: number;
      expenses: number;
      netCashflow: number;
    };
  };
  dataReport: {
    asOf: string;
    portfolio: {
      occupancyRatePct: number;
      occupiedProperties: number;
      totalProperties: number;
      monthlyRentRoll: number;
    };
    compliance: {
      complianceScorePct: number;
      expiredDocs: number;
      expiringDocs60d: number;
    };
    rentHealth: {
      totalOutstanding: number;
      collectionRatePct: number;
    };
  };
}
