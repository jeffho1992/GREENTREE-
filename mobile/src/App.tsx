import { useCallback, useEffect, useMemo, useState } from "react";
import {
  GreenTreeClient,
  loadConfig,
  saveConfig,
  type AnalyticsRes,
  type ConnectionConfig,
  type DashboardRes,
  type ExpenseItem,
  type InspectionItem,
  type MaintenanceTicketItem,
  type PropertyDetailRes,
  type PropertyItem,
  type RemindersRes,
  type RentRes,
  type TaxSummaryItem,
  type TenancyItem,
} from "./api";

type Tab = "overview" | "properties" | "rent" | "ops" | "finance" | "settings";

const copy = {
  en: {
    app: "GreenTree",
    sub: "UK Landlord Suite",
    tabs: { overview: "Overview", properties: "Portfolio", rent: "Rent", ops: "Ops", finance: "Finance" },
    kpis: {
      properties: "Properties",
      active: "Active",
      monthly: "Monthly Rent",
      overdue: "Overdue",
      repairs: "Open Repairs",
      taxNet: "UK Tax Net",
    },
    overdueRent: "Overdue & Due Rent",
    expiringDocs: "Expiring Certificates (60d)",
    compliance: "Compliance Alerts",
    allGood: "All clear",
    markPaid: "Mark Paid",
    undo: "Undo",
    addProperty: "+ Add Property",
    addTicket: "+ Log Maintenance",
    addExpense: "+ Record Expense",
    addInspection: "+ Log Inspection",
    save: "Save",
    cancel: "Cancel",
    back: "Back",
    opsTabs: { maintenance: "Maintenance", inspections: "Inspections" },
    finTabs: { tax: "UK Tax & Expenses", reports: "PDF & Reminders" },
    reportsTitle: "PDF Reports & Pack",
    astPdf: "Tenancy Agreement (AST) PDF",
    statementPdf: "Rent Statement PDF",
    section13Pdf: "Section 13 Notice (Form 4A) PDF",
    portfolioPdf: "Portfolio Compliance PDF",
    taxPdf: "UK Tax Summary PDF",
    taxCsv: "HMRC Tax CSV",
    moveInPack: "Send Move-in Pack Email",
    remindersTitle: "Email Reminders",
    sendAll: "Send All Pending",
    sendTest: "Send Test Email",
    serverUrl: "Server URL",
    apiKey: "API Key (optional)",
    testConn: "Test Connection",
    language: "Language",
    connected: "Connected to GreenTree server",
    noData: "No records found",
    status: { all: "All", overdue: "Overdue", partial: "Partial", due: "Due", upcoming: "Upcoming", paid: "Paid" },
  },
  zh: {
    app: "GreenTree",
    sub: "英國業主管理系統",
    tabs: { overview: "概覽", properties: "物業", rent: "收租", ops: "維修/巡查", finance: "財務/報表" },
    kpis: {
      properties: "物業數目",
      active: "生效租約",
      monthly: "每月租金",
      overdue: "逾期欠租",
      repairs: "待處理維修",
      taxNet: "英國稅務淨利",
    },
    overdueRent: "逾期及即將到期租金",
    expiringDocs: "即將到期合規證書（60日）",
    compliance: "合規警報",
    allGood: "全部正常",
    markPaid: "標記已收",
    undo: "取消",
    addProperty: "+ 新增物業",
    addTicket: "+ 新增維修工單",
    addExpense: "+ 新增物業支出",
    addInspection: "+ 新增巡查紀錄",
    save: "儲存",
    cancel: "取消",
    back: "返回",
    opsTabs: { maintenance: "維修工單", inspections: "交吉與巡查" },
    finTabs: { tax: "稅務與支出", reports: "PDF 報表與提醒" },
    reportsTitle: "PDF 報表與入住合規包",
    astPdf: "英國租約範本（AST PDF）",
    statementPdf: "租金月結單（Rent Statement PDF）",
    section13Pdf: "Section 13 (Form 4A) 加租通知 PDF",
    portfolioPdf: "物業合規總覽 PDF",
    taxPdf: "英國稅務年度報表 PDF",
    taxCsv: "HMRC 報稅 CSV",
    moveInPack: "發送入住合規包電郵",
    remindersTitle: "電郵提醒",
    sendAll: "發送全部待發提醒",
    sendTest: "發送測試電郵",
    serverUrl: "伺服器網址（Server URL）",
    apiKey: "API 金鑰（可選）",
    testConn: "測試連線",
    language: "語言 / Language",
    connected: "已成功連線至 GreenTree 伺服器",
    noData: "暫無紀錄",
    status: { all: "全部", overdue: "逾期", partial: "部分已收", due: "待收", upcoming: "未到期", paid: "已收" },
  },
};

function fmtGBP(n: number) {
  return "£" + n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function TabIcon({ name }: { name: "overview" | "properties" | "rent" | "ops" | "finance" }) {
  const props = { width: 19, height: 19, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (name === "overview") {
    return (
      <svg {...props}>
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </svg>
    );
  }
  if (name === "properties") {
    return (
      <svg {...props}>
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
      </svg>
    );
  }
  if (name === "rent") {
    return (
      <svg {...props}>
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <path d="M2 10h20" />
      </svg>
    );
  }
  if (name === "ops") {
    return (
      <svg {...props}>
        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="M3 3v18h18" />
      <path d="m19 9-5 5-4-4-3 3" />
    </svg>
  );
}

export default function App() {
  const [cfg, setCfg] = useState<ConnectionConfig>(() => loadConfig());
  const [tab, setTab] = useState<Tab>("overview");
  const [opsSub, setOpsSub] = useState<"maintenance" | "inspections">("maintenance");
  const [finSub, setFinSub] = useState<"tax" | "reports">("tax");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [dash, setDash] = useState<DashboardRes | null>(null);
  const [propsList, setPropsList] = useState<PropertyItem[]>([]);
  const [propDetail, setPropDetail] = useState<PropertyDetailRes | null>(null);
  const [showAddProp, setShowAddProp] = useState(false);
  const [rentStatus, setRentStatus] = useState<string>("all");
  const [rentData, setRentData] = useState<RentRes | null>(null);

  const [tickets, setTickets] = useState<MaintenanceTicketItem[]>([]);
  const [showAddTicket, setShowAddTicket] = useState(false);
  const [inspections, setInspections] = useState<InspectionItem[]>([]);
  const [showAddInsp, setShowAddInsp] = useState(false);

  const [taxSummary, setTaxSummary] = useState<TaxSummaryItem | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsRes | null>(null);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [showAddExpense, setShowAddExpense] = useState(false);

  const [tenancies, setTenancies] = useState<TenancyItem[]>([]);
  const [selectedTenancyId, setSelectedTenancyId] = useState<string>("");
  const [reminders, setReminders] = useState<RemindersRes | null>(null);
  const [testEmail, setTestEmail] = useState("");

  const client = useMemo(() => new GreenTreeClient(cfg), [cfg]);
  const t = copy[cfg.lang];

  const loadTab = useCallback(
    async (target: Tab, rentFilter = rentStatus) => {
      if (target === "settings") return;
      setLoading(true);
      setError(null);
      try {
        if (target === "overview") {
          setDash(await client.dashboard());
        } else if (target === "properties") {
          const res = await client.properties();
          setPropsList(res.properties);
        } else if (target === "rent") {
          setRentData(await client.rent(rentFilter));
        } else if (target === "ops") {
          const [pRes, mRes, iRes] = await Promise.all([
            client.properties(),
            client.maintenance(),
            client.inspections(),
          ]);
          setPropsList(pRes.properties);
          setTickets(mRes.tickets);
          setInspections(iRes.inspections);
        } else if (target === "finance") {
          const [pRes, taxRes, expRes, tenRes, remRes, anaRes] = await Promise.all([
            client.properties(),
            client.taxSummary(),
            client.expenses(),
            client.tenancies(),
            client.reminders(),
            client.analytics().catch(() => null),
          ]);
          setPropsList(pRes.properties);
          setTaxSummary(taxRes.summary);
          setExpenses(expRes.expenses);
          setTenancies(tenRes.tenancies);
          if (!selectedTenancyId && tenRes.tenancies[0]) {
            setSelectedTenancyId(tenRes.tenancies[0].id);
          }
          setReminders(remRes);
          setAnalytics(anaRes);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
      }
    },
    [client, rentStatus, selectedTenancyId]
  );

  useEffect(() => {
    void loadTab(tab);
  }, [tab, loadTab]);

  async function handleMarkPaid(id: string, amount: number, unmark = false) {
    setError(null);
    try {
      await client.markRentPaid(id, unmark ? { unmark: true } : { paidAmount: amount, method: "bank" });
      await loadTab(tab);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function openProperty(id: string) {
    setLoading(true);
    setError(null);
    try {
      setPropDetail(await client.propertyDetail(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateProperty(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(null);
    try {
      await client.createProperty({
        name: String(fd.get("name") || ""),
        addressLine1: String(fd.get("addressLine1") || ""),
        city: String(fd.get("city") || ""),
        postcode: String(fd.get("postcode") || ""),
        propertyType: String(fd.get("propertyType") || "house"),
        bedrooms: Number(fd.get("bedrooms") || 2),
        hasGas: true,
      });
      setShowAddProp(false);
      await loadTab("properties");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleCreateTicket(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(null);
    try {
      await client.createMaintenance({
        propertyId: String(fd.get("propertyId") || ""),
        title: String(fd.get("title") || ""),
        category: String(fd.get("category") || "plumbing"),
        priority: String(fd.get("priority") || "medium"),
        contractorName: String(fd.get("contractorName") || "") || undefined,
        estimatedCost: Number(fd.get("estimatedCost") || 0) || undefined,
      });
      setShowAddTicket(false);
      await loadTab("ops");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleCreateInspection(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(null);
    try {
      await client.createInspection({
        propertyId: String(fd.get("propertyId") || ""),
        type: (String(fd.get("type") || "check_in") as "check_in" | "routine" | "check_out"),
        date: String(fd.get("date") || todayIso()),
        gasMeter: String(fd.get("gasMeter") || "") || undefined,
        electricMeter: String(fd.get("electricMeter") || "") || undefined,
        waterMeter: String(fd.get("waterMeter") || "") || undefined,
        keysHandedOver: String(fd.get("keysHandedOver") || "") || undefined,
        overallNotes: String(fd.get("overallNotes") || "") || undefined,
      });
      setShowAddInsp(false);
      await loadTab("ops");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleCreateExpense(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(null);
    try {
      await client.createExpense({
        propertyId: String(fd.get("propertyId") || ""),
        date: String(fd.get("date") || todayIso()),
        category: String(fd.get("category") || "repairs"),
        description: String(fd.get("description") || ""),
        amount: Number(fd.get("amount") || 0),
        vendor: String(fd.get("vendor") || "") || undefined,
        allowableForTax: true,
      });
      setShowAddExpense(false);
      await loadTab("finance");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleTestConnection() {
    setError(null);
    setNotice(null);
    try {
      const res = await client.health();
      if (res.ok) setNotice(`${t.connected} (v${res.version})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleSendAllReminders() {
    setError(null);
    setNotice(null);
    try {
      const res = await client.runReminders();
      setNotice(`Sent: ${res.sent}, Failed: ${res.failed}, Skipped: ${res.skipped}`);
      await loadTab("finance");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleSendTestEmail() {
    if (!testEmail.trim()) return;
    setError(null);
    setNotice(null);
    try {
      const res = await client.sendTestEmail(testEmail.trim());
      setNotice(res.log.status === "sent" ? "Test email sent!" : `Failed: ${res.log.error}`);
      await loadTab("finance");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleSendMoveInPack() {
    if (!selectedTenancyId) return;
    setError(null);
    setNotice(null);
    try {
      const res = await client.sendMoveInPack(selectedTenancyId);
      setNotice(res.log.status === "sent" ? "Move-in pack sent!" : `Failed: ${res.log.error}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function updateCfg(patch: Partial<ConnectionConfig>) {
    const next = { ...cfg, ...patch };
    setCfg(next);
    saveConfig(next);
  }

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand-wrap">
          <div className="brand-icon">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22v-7" />
              <path d="M9 22h6" />
              <path d="M12 3 5 11h4l-3 5h12l-3-5h4L12 3z" />
            </svg>
          </div>
          <div>
            <h1>{t.app}</h1>
            <div className="top-bar-sub">{t.sub}</div>
          </div>
        </div>
        <div className="top-actions">
          <button
            type="button"
            className="icon-btn"
            aria-label="Refresh"
            onClick={() => void loadTab(tab)}
            disabled={loading}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
          </button>
          <button
            type="button"
            className={`icon-btn ${tab === "settings" ? "active" : ""}`}
            aria-label="Settings"
            onClick={() => setTab(tab === "settings" ? "overview" : "settings")}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
        </div>
      </header>

      <main className="content">
        {error && <div className="error-box">{error}</div>}
        {notice && <div className="success-box">{notice}</div>}

        {tab === "overview" && dash && (
          <>
            <div className="kpi-grid">
              <div className="kpi">
                <div className="kpi-label">{t.kpis.properties}</div>
                <div className="kpi-value">{dash.stats.totalProperties}</div>
              </div>
              <div className="kpi positive">
                <div className="kpi-label">{t.kpis.active}</div>
                <div className="kpi-value good">{dash.stats.activeTenancies}</div>
              </div>
              <div className="kpi positive">
                <div className="kpi-label">{t.kpis.monthly}</div>
                <div className="kpi-value good">{fmtGBP(dash.stats.monthlyRent)}</div>
              </div>
              <div className={`kpi ${dash.stats.overdueCount > 0 ? "danger" : ""}`}>
                <div className="kpi-label">{t.kpis.overdue}</div>
                <div className={`kpi-value ${dash.stats.overdueCount > 0 ? "alert" : ""}`}>
                  {dash.stats.overdueCount > 0 ? fmtGBP(dash.stats.overdueAmount) : "£0.00"}
                </div>
              </div>
              <div className={`kpi ${(dash.stats.openMaintenanceCount ?? 0) > 0 ? "warning" : ""}`}>
                <div className="kpi-label">{t.kpis.repairs}</div>
                <div className={`kpi-value ${(dash.stats.openMaintenanceCount ?? 0) > 0 ? "alert" : ""}`}>
                  {dash.stats.openMaintenanceCount ?? 0}
                </div>
              </div>
              <div className={`kpi ${(dash.stats.taxYearNetProfit ?? 0) >= 0 ? "positive" : "danger"}`}>
                <div className="kpi-label">{t.kpis.taxNet}</div>
                <div className={`kpi-value ${(dash.stats.taxYearNetProfit ?? 0) >= 0 ? "good" : "alert"}`}>
                  {fmtGBP(dash.stats.taxYearNetProfit ?? 0)}
                </div>
              </div>
            </div>

            {(dash.openMaintenance?.length ?? 0) > 0 && (
              <div className="card">
                <div className="card-title">
                  <span>{t.opsTabs.maintenance} ({dash.openMaintenance!.length})</span>
                </div>
                {dash.openMaintenance!.map((m) => (
                  <div className="row" key={m.id}>
                    <div>
                      <div className="row-title">{m.title}</div>
                      <div className="muted">
                        {m.propertyName} · {m.priority} · {m.reportedDate}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => void client.resolveMaintenance(m.id).then(() => loadTab(tab))}
                    >
                      Resolve
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="card">
              <div className="card-title">{t.overdueRent}</div>
              {dash.overdueRent.length === 0 && dash.dueSoonRent.length === 0 ? (
                <div className="muted">{t.allGood}</div>
              ) : (
                [...dash.overdueRent, ...dash.dueSoonRent].slice(0, 8).map((p) => (
                  <div className="row" key={p.id}>
                    <div>
                      <div className="row-title">{p.propertyName}</div>
                      <div className="muted">
                        {p.dueDate} · {fmtGBP(p.outstanding)}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span className={`badge ${p.status === "overdue" ? "red" : p.status === "partial" ? "amber" : "blue"}`}>
                        {t.status[p.status]}
                      </span>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleMarkPaid(p.id, p.amount)}>
                        {t.markPaid}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="card">
              <div className="card-title">{t.expiringDocs}</div>
              {dash.expiringDocs.length === 0 ? (
                <div className="muted">{t.allGood}</div>
              ) : (
                dash.expiringDocs.map((d) => (
                  <div className="row" key={d.id}>
                    <div>
                      <div className="row-title">{d.propertyName}</div>
                      <div className="muted">{d.name}</div>
                    </div>
                    <span className={`badge ${d.daysUntilExpiry < 0 ? "red" : "amber"}`}>{d.expiryDate}</span>
                  </div>
                ))
              )}
            </div>

            <div className="card">
              <div className="card-title">{t.compliance}</div>
              {dash.complianceIssues.length === 0 ? (
                <div className="muted">{t.allGood}</div>
              ) : (
                dash.complianceIssues.map((c) => (
                  <div className="row" key={c.propertyId}>
                    <div className="row-title">{c.propertyName}</div>
                    <span className="badge red">{c.badCount} issue(s)</span>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {tab === "properties" && (
          <>
            {propDetail ? (
              <div className="card">
                <div className="card-title">
                  <span>{propDetail.property.name}</span>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setPropDetail(null)}>
                    {t.back}
                  </button>
                </div>
                <div className="muted">
                  {propDetail.property.addressLine1}, {propDetail.property.city} {propDetail.property.postcode}
                </div>
                {propDetail.compliance.map((c) => (
                  <div className="row" key={c.key}>
                    <span style={{ fontSize: 13 }}>{c.label}</span>
                    <span className={`badge ${c.status === "ok" ? "green" : c.status === "na" ? "zinc" : c.status === "expiring" ? "amber" : "red"}`}>
                      {c.status}
                    </span>
                  </div>
                ))}
              </div>
            ) : showAddProp ? (
              <form className="card" onSubmit={handleCreateProperty}>
                <div className="card-title">{t.addProperty}</div>
                <div className="field">
                  <label>Property Name</label>
                  <input className="input" name="name" required />
                </div>
                <div className="field">
                  <label>Address Line 1</label>
                  <input className="input" name="addressLine1" required />
                </div>
                <div className="grid-2">
                  <div className="field">
                    <label>City</label>
                    <input className="input" name="city" required />
                  </div>
                  <div className="field">
                    <label>Postcode</label>
                    <input className="input" name="postcode" required />
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                    {t.save}
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => setShowAddProp(false)}>
                    {t.cancel}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <button type="button" className="btn btn-primary" onClick={() => setShowAddProp(true)}>
                  {t.addProperty}
                </button>
                <div className="card">
                  <div className="card-title">
                    <span>{t.tabs.properties} ({propsList.length})</span>
                  </div>
                  {propsList.length === 0 ? (
                    <div className="muted">{t.noData}</div>
                  ) : (
                    propsList.map((p) => (
                      <div className="row" key={p.id} onClick={() => void openProperty(p.id)} style={{ cursor: "pointer" }}>
                        <div>
                          <div className="row-title">{p.name}</div>
                          <div className="muted">
                            {p.addressLine1}, {p.postcode}
                            {p.activeRentAmount ? ` · ${fmtGBP(p.activeRentAmount)}` : ""}
                          </div>
                        </div>
                        <span className={`badge ${p.complianceIssues === 0 ? "green" : "red"}`}>
                          {p.complianceIssues === 0 ? "OK" : `${p.complianceIssues}!`}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </>
        )}

        {tab === "rent" && (
          <>
            <div className="pills">
              {(["all", "overdue", "due", "partial", "paid"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`pill ${rentStatus === st ? "active" : ""}`}
                  onClick={() => {
                    setRentStatus(st);
                    void loadTab("rent", st);
                  }}
                >
                  {t.status[st]}
                </button>
              ))}
            </div>
            {rentData && (
              <>
                <div className="kpi-grid">
                  <div className="kpi positive">
                    <div className="kpi-label">Collected</div>
                    <div className="kpi-value good">{fmtGBP(rentData.summary.totalCollected)}</div>
                  </div>
                  <div className={`kpi ${rentData.summary.totalOutstanding > 0 ? "danger" : ""}`}>
                    <div className="kpi-label">Outstanding</div>
                    <div className={`kpi-value ${rentData.summary.totalOutstanding > 0 ? "alert" : ""}`}>
                      {fmtGBP(rentData.summary.totalOutstanding)}
                    </div>
                  </div>
                </div>
                <div className="card">
                  {rentData.payments.length === 0 ? (
                    <div className="muted">{t.noData}</div>
                  ) : (
                    rentData.payments.map((p) => (
                      <div className="row" key={p.id}>
                        <div>
                          <div className="row-title">{p.propertyName}</div>
                          <div className="muted">
                            {p.dueDate} · {fmtGBP(p.amount)}
                          </div>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span className={`badge ${p.status === "paid" ? "green" : p.status === "overdue" ? "red" : p.status === "partial" ? "amber" : "blue"}`}>
                            {t.status[p.status]}
                          </span>
                          {p.paidDate ? (
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => void handleMarkPaid(p.id, p.amount, true)}>
                              {t.undo}
                            </button>
                          ) : (
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleMarkPaid(p.id, p.amount)}>
                              {t.markPaid}
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </>
        )}

        {tab === "ops" && (
          <>
            <div className="segmented">
              <button
                type="button"
                className={`seg-btn ${opsSub === "maintenance" ? "active" : ""}`}
                onClick={() => setOpsSub("maintenance")}
              >
                {t.opsTabs.maintenance} ({tickets.filter((m) => m.status !== "resolved").length})
              </button>
              <button
                type="button"
                className={`seg-btn ${opsSub === "inspections" ? "active" : ""}`}
                onClick={() => setOpsSub("inspections")}
              >
                {t.opsTabs.inspections} ({inspections.length})
              </button>
            </div>

            {opsSub === "maintenance" ? (
              showAddTicket ? (
                <form className="card" onSubmit={handleCreateTicket}>
                  <div className="card-title">{t.addTicket}</div>
                  <div className="field">
                    <label>Property</label>
                    <select className="select" name="propertyId" required>
                      {propsList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Issue Title</label>
                    <input className="input" name="title" required placeholder="e.g. Boiler pressure drop" />
                  </div>
                  <div className="grid-2">
                    <div className="field">
                      <label>Category</label>
                      <select className="select" name="category" defaultValue="plumbing">
                        <option value="plumbing">Plumbing</option>
                        <option value="heating">Heating</option>
                        <option value="electrical">Electrical</option>
                        <option value="appliances">Appliances</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Priority</label>
                      <select className="select" name="priority" defaultValue="medium">
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="emergency">Emergency</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid-2">
                    <div className="field">
                      <label>Contractor</label>
                      <input className="input" name="contractorName" />
                    </div>
                    <div className="field">
                      <label>Est. Cost (£)</label>
                      <input className="input" name="estimatedCost" type="number" step="0.01" />
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                      {t.save}
                    </button>
                    <button type="button" className="btn btn-outline" onClick={() => setShowAddTicket(false)}>
                      {t.cancel}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <button type="button" className="btn btn-primary" onClick={() => setShowAddTicket(true)}>
                    {t.addTicket}
                  </button>
                  <div className="card">
                    {tickets.length === 0 ? (
                      <div className="muted">{t.noData}</div>
                    ) : (
                      tickets.map((m) => (
                        <div className="row" key={m.id}>
                          <div>
                            <div className="row-title">{m.title}</div>
                            <div className="muted">
                              {m.propertyName ?? ""} · {m.priority} · {m.reportedDate}
                              {m.actualCost ? ` · ${fmtGBP(m.actualCost)}` : ""}
                            </div>
                          </div>
                          {m.status === "resolved" ? (
                            <span className="badge green">resolved</span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => void client.resolveMaintenance(m.id, { recordExpense: true }).then(() => loadTab("ops"))}
                            >
                              Resolve
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </>
              )
            ) : showAddInsp ? (
              <form className="card" onSubmit={handleCreateInspection}>
                <div className="card-title">{t.addInspection}</div>
                <div className="field">
                  <label>Property</label>
                  <select className="select" name="propertyId" required>
                    {propsList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid-2">
                  <div className="field">
                    <label>Type</label>
                    <select className="select" name="type" defaultValue="check_in">
                      <option value="check_in">Check-in</option>
                      <option value="routine">Routine</option>
                      <option value="check_out">Check-out</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Date</label>
                    <input className="input" name="date" type="date" defaultValue={todayIso()} />
                  </div>
                </div>
                <div className="grid-2">
                  <div className="field">
                    <label>Gas Meter</label>
                    <input className="input" name="gasMeter" />
                  </div>
                  <div className="field">
                    <label>Electric Meter</label>
                    <input className="input" name="electricMeter" />
                  </div>
                </div>
                <div className="grid-2">
                  <div className="field">
                    <label>Water Meter</label>
                    <input className="input" name="waterMeter" />
                  </div>
                  <div className="field">
                    <label>Keys Handed Over</label>
                    <input className="input" name="keysHandedOver" />
                  </div>
                </div>
                <div className="field">
                  <label>Summary Notes</label>
                  <input className="input" name="overallNotes" />
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                    {t.save}
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => setShowAddInsp(false)}>
                    {t.cancel}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <button type="button" className="btn btn-primary" onClick={() => setShowAddInsp(true)}>
                  {t.addInspection}
                </button>
                <div className="card">
                  {inspections.length === 0 ? (
                    <div className="muted">{t.noData}</div>
                  ) : (
                    inspections.map((insp) => (
                      <div className="row" key={insp.id}>
                        <div>
                          <div className="row-title">{insp.propertyName ?? "Property"}</div>
                          <div className="muted">
                            {insp.type.replace("_", " ")} · {insp.date}
                            {insp.gasMeter ? ` · Gas ${insp.gasMeter}` : ""}
                          </div>
                        </div>
                        <a
                          className="btn btn-outline btn-sm"
                          href={client.pdfUrl("inspection", { inspectionId: insp.id })}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          PDF
                        </a>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </>
        )}

        {tab === "finance" && (
          <>
            <div className="segmented">
              <button
                type="button"
                className={`seg-btn ${finSub === "tax" ? "active" : ""}`}
                onClick={() => setFinSub("tax")}
              >
                {t.finTabs.tax}
              </button>
              <button
                type="button"
                className={`seg-btn ${finSub === "reports" ? "active" : ""}`}
                onClick={() => setFinSub("reports")}
              >
                {t.finTabs.reports}
              </button>
            </div>

            {finSub === "tax" ? (
              <>
                {taxSummary && (
                  <div className="kpi-grid">
                    <div className="kpi positive">
                      <div className="kpi-label">Rent ({taxSummary.label})</div>
                      <div className="kpi-value good">{fmtGBP(taxSummary.totalRentCollected)}</div>
                    </div>
                    <div className="kpi">
                      <div className="kpi-label">Allowable Exp.</div>
                      <div className="kpi-value">{fmtGBP(taxSummary.totalAllowableExpenses)}</div>
                    </div>
                    <div className={`kpi ${taxSummary.netTaxableProfit >= 0 ? "positive" : "danger"}`} style={{ gridColumn: "span 2" }}>
                      <div className="kpi-label">UK Taxable Net Profit ({taxSummary.from} → {taxSummary.to})</div>
                      <div className={`kpi-value ${taxSummary.netTaxableProfit >= 0 ? "good" : "alert"}`}>
                        {fmtGBP(taxSummary.netTaxableProfit)}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid-2">
                  <a
                    className="btn btn-primary"
                    href={client.pdfUrl("tax-summary", { format: "pdf" })}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t.taxPdf}
                  </a>
                  <a
                    className="btn btn-outline"
                    href={client.pdfUrl("tax-summary", { format: "csv" })}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t.taxCsv}
                  </a>
                </div>

                {showAddExpense ? (
                  <form className="card" onSubmit={handleCreateExpense}>
                    <div className="card-title">{t.addExpense}</div>
                    <div className="field">
                      <label>Property</label>
                      <select className="select" name="propertyId" required>
                        {propsList.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid-2">
                      <div className="field">
                        <label>Category</label>
                        <select className="select" name="category" defaultValue="repairs">
                          <option value="repairs">Repairs</option>
                          <option value="insurance">Insurance</option>
                          <option value="certificates">Certificates</option>
                          <option value="mortgage_interest">Mortgage Interest</option>
                          <option value="management">Management</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <div className="field">
                        <label>Amount (£)</label>
                        <input className="input" name="amount" type="number" step="0.01" required />
                      </div>
                    </div>
                    <div className="grid-2">
                      <div className="field">
                        <label>Date</label>
                        <input className="input" name="date" type="date" defaultValue={todayIso()} />
                      </div>
                      <div className="field">
                        <label>Vendor</label>
                        <input className="input" name="vendor" />
                      </div>
                    </div>
                    <div className="field">
                      <label>Description</label>
                      <input className="input" name="description" required placeholder="e.g. Annual CP12 gas check" />
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                        {t.save}
                      </button>
                      <button type="button" className="btn btn-outline" onClick={() => setShowAddExpense(false)}>
                        {t.cancel}
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <button type="button" className="btn btn-outline" onClick={() => setShowAddExpense(true)}>
                      {t.addExpense}
                    </button>
                    <div className="card">
                      <div className="card-title">Expenses ({expenses.length})</div>
                      {expenses.length === 0 ? (
                        <div className="muted">{t.noData}</div>
                      ) : (
                        expenses.slice(0, 15).map((e) => (
                          <div className="row" key={e.id}>
                            <div>
                              <div className="row-title">{e.description}</div>
                              <div className="muted">
                                {e.date} · {e.category.replace("_", " ")}
                              </div>
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              <strong style={{ fontSize: 13.5 }}>{fmtGBP(e.amount)}</strong>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => void client.deleteExpense(e.id).then(() => loadTab("finance"))}
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}
              </>
            ) : (
              <>
                {analytics && (
                  <div className="kpi-grid">
                    <div className="kpi positive">
                      <div className="kpi-label">Collection Rate</div>
                      <div className="kpi-value good">{analytics.financeReport.totals.collectionRatePct.toFixed(1)}%</div>
                    </div>
                    <div className="kpi positive">
                      <div className="kpi-label">Occupancy</div>
                      <div className="kpi-value good">{analytics.dataReport.portfolio.occupancyRatePct.toFixed(1)}%</div>
                    </div>
                    <div className={`kpi ${analytics.dataReport.compliance.complianceScorePct === 100 ? "positive" : "danger"}`}>
                      <div className="kpi-label">Compliance</div>
                      <div className={`kpi-value ${analytics.dataReport.compliance.complianceScorePct === 100 ? "good" : "alert"}`}>
                        {analytics.dataReport.compliance.complianceScorePct.toFixed(1)}%
                      </div>
                    </div>
                    <div className={`kpi ${analytics.financeReport.totals.netCashflow >= 0 ? "positive" : "danger"}`}>
                      <div className="kpi-label">12m Net Cash</div>
                      <div className={`kpi-value ${analytics.financeReport.totals.netCashflow >= 0 ? "good" : "alert"}`}>
                        {fmtGBP(analytics.financeReport.totals.netCashflow)}
                      </div>
                    </div>
                  </div>
                )}

                <div className="card">
                  <div className="card-title">Finance &amp; Data Reports</div>
                  <div className="grid-2">
                    <a
                      className="btn btn-primary"
                      href={client.pdfUrl("finance-report", { format: "pdf" })}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Finance PDF
                    </a>
                    <a
                      className="btn btn-outline"
                      href={client.pdfUrl("finance-report", { format: "csv" })}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Finance CSV
                    </a>
                    <a
                      className="btn btn-primary"
                      href={client.pdfUrl("data-report", { format: "pdf" })}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Data Report PDF
                    </a>
                    <a
                      className="btn btn-outline"
                      href={client.pdfUrl("data-report", { format: "csv" })}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Data Report CSV
                    </a>
                  </div>
                  <a
                    className="btn btn-outline"
                    href={client.pdfUrl("data-export", { dataset: "all" })}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Full Portfolio Backup (JSON)
                  </a>
                </div>

                <div className="card">
                  <div className="card-title">{t.reportsTitle}</div>
                  {tenancies.length > 0 && (
                    <>
                      <select className="select" value={selectedTenancyId} onChange={(e) => setSelectedTenancyId(e.target.value)}>
                        {tenancies.map((ten) => (
                          <option key={ten.id} value={ten.id}>
                            {ten.propertyName} — {ten.tenantNames.join(", ") || "—"} ({ten.startDate})
                          </option>
                        ))}
                      </select>
                      <a
                        className="btn btn-primary"
                        href={client.pdfUrl("tenancy-agreement", { tenancyId: selectedTenancyId })}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t.astPdf}
                      </a>
                      <a
                        className="btn btn-outline"
                        href={client.pdfUrl("rent-statement", { tenancyId: selectedTenancyId })}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t.statementPdf}
                      </a>
                      <a
                        className="btn btn-outline"
                        href={client.pdfUrl("section13", { tenancyId: selectedTenancyId })}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t.section13Pdf}
                      </a>
                      <button type="button" className="btn btn-outline" onClick={() => void handleSendMoveInPack()}>
                        {t.moveInPack}
                      </button>
                    </>
                  )}
                  <a
                    className="btn btn-outline"
                    href={client.pdfUrl("portfolio-summary")}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t.portfolioPdf}
                  </a>
                </div>

                <div className="card">
                  <div className="card-title">
                    <span>{t.remindersTitle}</span>
                    {reminders && (
                      <span className={`badge ${reminders.smtpConfigured ? "green" : "amber"}`}>
                        {reminders.smtpConfigured ? "SMTP Ready" : "SMTP Not Set"}
                      </span>
                    )}
                  </div>
                  <button type="button" className="btn btn-primary" onClick={() => void handleSendAllReminders()}>
                    {t.sendAll} ({reminders?.pending.length ?? 0})
                  </button>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      className="input"
                      type="email"
                      placeholder="test@example.com"
                      value={testEmail}
                      onChange={(e) => setTestEmail(e.target.value)}
                    />
                    <button type="button" className="btn btn-outline" onClick={() => void handleSendTestEmail()}>
                      {t.sendTest}
                    </button>
                  </div>
                  {reminders &&
                    reminders.pending.slice(0, 6).map((r) => (
                      <div className="row" key={r.id}>
                        <div>
                          <div className="row-title">{r.propertyName}</div>
                          <div className="muted">
                            {r.recipient} · {r.dueDate}
                          </div>
                        </div>
                        <span className={`badge ${r.type.includes("overdue") || r.type.includes("expired") ? "red" : "amber"}`}>
                          {r.type}
                        </span>
                      </div>
                    ))}
                </div>
              </>
            )}
          </>
        )}

        {tab === "settings" && (
          <div className="card">
            <div className="card-title">
              <span>{t.language} &amp; Server</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setTab("overview")}>
                {t.back}
              </button>
            </div>
            <div className="field">
              <label>{t.serverUrl}</label>
              <input
                className="input"
                value={cfg.baseUrl}
                onChange={(e) => updateCfg({ baseUrl: e.target.value })}
                placeholder="https://your-greentree-server.com"
              />
            </div>
            <div className="field">
              <label>{t.apiKey}</label>
              <input
                className="input"
                type="password"
                value={cfg.apiKey}
                onChange={(e) => updateCfg({ apiKey: e.target.value })}
                placeholder="Optional shared API key"
              />
            </div>
            <div className="field">
              <label>{t.language}</label>
              <select
                className="select"
                value={cfg.lang}
                onChange={(e) => updateCfg({ lang: e.target.value === "zh" ? "zh" : "en" })}
              >
                <option value="zh">繁體中文</option>
                <option value="en">English</option>
              </select>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => void handleTestConnection()}>
              {t.testConn}
            </button>
          </div>
        )}
      </main>

      <nav className="bottom-nav">
        {(["overview", "properties", "rent", "ops", "finance"] as const).map((key) => (
          <button
            key={key}
            type="button"
            className={`tab-btn ${tab === key ? "active" : ""}`}
            onClick={() => {
              setPropDetail(null);
              setShowAddProp(false);
              setTab(key);
            }}
          >
            <TabIcon name={key} />
            <span>{t.tabs[key]}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
