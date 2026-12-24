import { useCallback, useEffect, useMemo, useState } from "react";
import {
  GreenTreeClient,
  loadConfig,
  saveConfig,
  type ConnectionConfig,
  type DashboardRes,
  type PropertyDetailRes,
  type PropertyItem,
  type RemindersRes,
  type RentRes,
  type TenancyItem,
} from "./api";

type Tab = "overview" | "properties" | "rent" | "reports" | "settings";

const copy = {
  en: {
    app: "GreenTree PMS",
    refresh: "Refresh",
    tabs: { overview: "Overview", properties: "Properties", rent: "Rent", reports: "PDF & Mail", settings: "Settings" },
    kpis: { properties: "Properties", active: "Active Tenancies", monthly: "Monthly Rent", overdue: "Overdue" },
    overdueRent: "Overdue & Due Rent",
    expiringDocs: "Expiring Certificates (60d)",
    compliance: "Compliance Alerts",
    allGood: "All clear",
    markPaid: "Mark Paid",
    undo: "Undo",
    addProperty: "+ Add Property",
    save: "Save",
    cancel: "Cancel",
    back: "Back",
    reportsTitle: "PDF Reports",
    astPdf: "Tenancy Agreement (AST) PDF",
    statementPdf: "Rent Statement PDF",
    portfolioPdf: "Portfolio Summary PDF",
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
    app: "GreenTree 物業管理",
    refresh: "重新整理",
    tabs: { overview: "概覽", properties: "物業", rent: "收租", reports: "報表/提醒", settings: "設定" },
    kpis: { properties: "物業數目", active: "生效中租約", monthly: "每月租金", overdue: "逾期欠租" },
    overdueRent: "逾期及即將到期租金",
    expiringDocs: "即將到期合規文件（60日）",
    compliance: "合規項目警報",
    allGood: "全部正常",
    markPaid: "標記已收",
    undo: "取消收款",
    addProperty: "+ 新增物業",
    save: "儲存",
    cancel: "取消",
    back: "返回",
    reportsTitle: "報表與 PDF 下載",
    astPdf: "下載英國租約範本（AST PDF）",
    statementPdf: "下載租金月結單（Rent Statement PDF）",
    portfolioPdf: "下載物業合規總覽 PDF",
    remindersTitle: "電郵提醒",
    sendAll: "發送所有待發提醒",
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

export default function App() {
  const [cfg, setCfg] = useState<ConnectionConfig>(() => loadConfig());
  const [tab, setTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [dash, setDash] = useState<DashboardRes | null>(null);
  const [propsList, setPropsList] = useState<PropertyItem[]>([]);
  const [propDetail, setPropDetail] = useState<PropertyDetailRes | null>(null);
  const [showAddProp, setShowAddProp] = useState(false);
  const [rentStatus, setRentStatus] = useState<string>("all");
  const [rentData, setRentData] = useState<RentRes | null>(null);
  const [tenancies, setTenancies] = useState<TenancyItem[]>([]);
  const [selectedTenancyId, setSelectedTenancyId] = useState<string>("");
  const [reminders, setReminders] = useState<RemindersRes | null>(null);
  const [testEmail, setTestEmail] = useState("");

  const client = useMemo(() => new GreenTreeClient(cfg), [cfg]);
  const t = copy[cfg.lang];

  const loadTab = useCallback(
    async (target: Tab, rentFilter = rentStatus) => {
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
        } else if (target === "reports") {
          const [tenRes, remRes] = await Promise.all([client.tenancies(), client.reminders()]);
          setTenancies(tenRes.tenancies);
          if (!selectedTenancyId && tenRes.tenancies[0]) {
            setSelectedTenancyId(tenRes.tenancies[0].id);
          }
          setReminders(remRes);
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
    if (tab !== "settings") {
      void loadTab(tab);
    }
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
        hasGas: fd.get("hasGas") === "on",
      });
      setShowAddProp(false);
      await loadTab("properties");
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
      await loadTab("reports");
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
      await loadTab("reports");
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
        <h1>🌳 {t.app}</h1>
        <button type="button" onClick={() => void loadTab(tab)} disabled={loading}>
          {loading ? "..." : t.refresh}
        </button>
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
              <div className="kpi">
                <div className="kpi-label">{t.kpis.active}</div>
                <div className="kpi-value">{dash.stats.activeTenancies}</div>
              </div>
              <div className="kpi">
                <div className="kpi-label">{t.kpis.monthly}</div>
                <div className="kpi-value">{fmtGBP(dash.stats.monthlyRent)}</div>
              </div>
              <div className="kpi">
                <div className="kpi-label">{t.kpis.overdue}</div>
                <div className={`kpi-value ${dash.stats.overdueCount > 0 ? "alert" : ""}`}>
                  {dash.stats.overdueCount > 0 ? fmtGBP(dash.stats.overdueAmount) : "£0.00"}
                </div>
              </div>
              <div className="kpi">
                <div className="kpi-label">Open Repairs</div>
                <div className={`kpi-value ${(dash.stats.openMaintenanceCount ?? 0) > 0 ? "alert" : ""}`}>
                  {dash.stats.openMaintenanceCount ?? 0}
                </div>
              </div>
              <div className="kpi">
                <div className="kpi-label">UK Tax Net</div>
                <div className="kpi-value">{fmtGBP(dash.stats.taxYearNetProfit ?? 0)}</div>
              </div>
            </div>

            {(dash.openMaintenance?.length ?? 0) > 0 && (
              <div className="card">
                <div className="card-title">Maintenance Tickets ({dash.openMaintenance!.length})</div>
                {dash.openMaintenance!.map((m) => (
                  <div className="row" key={m.id}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{m.title}</div>
                      <div className="muted">
                        {m.propertyName} · {m.priority} · {m.reportedDate}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        void client.resolveMaintenance(m.id).then(() => loadTab(tab));
                      }}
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
                      <div style={{ fontWeight: 600 }}>{p.propertyName}</div>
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
                      <div style={{ fontWeight: 600 }}>{d.propertyName}</div>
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
                    <div style={{ fontWeight: 600 }}>{c.propertyName}</div>
                    <span className="badge red">{c.badCount}</span>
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
                <div className="field">
                  <label>City</label>
                  <input className="input" name="city" required />
                </div>
                <div className="field">
                  <label>Postcode</label>
                  <input className="input" name="postcode" required />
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
                  {propsList.length === 0 ? (
                    <div className="muted">{t.noData}</div>
                  ) : (
                    propsList.map((p) => (
                      <div className="row" key={p.id} onClick={() => void openProperty(p.id)} style={{ cursor: "pointer" }}>
                        <div>
                          <div style={{ fontWeight: 600 }}>{p.name}</div>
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
              <div className="card">
                {rentData.payments.length === 0 ? (
                  <div className="muted">{t.noData}</div>
                ) : (
                  rentData.payments.map((p) => (
                    <div className="row" key={p.id}>
                      <div>
                        <div style={{ fontWeight: 600 }}>{p.propertyName}</div>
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
            )}
          </>
        )}

        {tab === "reports" && (
          <>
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
                    📄 {t.astPdf}
                  </a>
                  <a
                    className="btn btn-outline"
                    href={client.pdfUrl("rent-statement", { tenancyId: selectedTenancyId })}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    📊 {t.statementPdf}
                  </a>
                  <a
                    className="btn btn-outline"
                    href={client.pdfUrl("section13", { tenancyId: selectedTenancyId })}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    📑 Section 13 Notice PDF
                  </a>
                </>
              )}
              <a
                className="btn btn-outline"
                href={client.pdfUrl("portfolio-summary")}
                target="_blank"
                rel="noopener noreferrer"
              >
                🏢 {t.portfolioPdf}
              </a>
              <a
                className="btn btn-outline"
                href={client.pdfUrl("tax-summary", { format: "pdf" })}
                target="_blank"
                rel="noopener noreferrer"
              >
                💷 UK Tax Summary PDF
              </a>
            </div>

            {reminders && (
              <div className="card">
                <div className="card-title">
                  <span>
                    {t.remindersTitle} ({reminders.pending.length})
                  </span>
                  {reminders.pending.length > 0 && reminders.smtpConfigured && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleSendAllReminders()}>
                      {t.sendAll}
                    </button>
                  )}
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="input"
                    type="email"
                    placeholder="test@example.com"
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={!reminders.smtpConfigured}
                    onClick={() => void handleSendTestEmail()}
                  >
                    {t.sendTest}
                  </button>
                </div>
                {reminders.pending.length === 0 ? (
                  <div className="muted">{t.allGood}</div>
                ) : (
                  reminders.pending.map((r) => (
                    <div className="row" key={r.id}>
                      <div>
                        <div style={{ fontWeight: 600 }}>{r.propertyName}</div>
                        <div className="muted">
                          {r.recipient} · {r.dueDate}
                        </div>
                      </div>
                      <span className={`badge ${r.type.includes("overdue") || r.type.includes("expired") ? "red" : "amber"}`}>
                        {r.type}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}

        {tab === "settings" && (
          <div className="card">
            <div className="card-title">{t.tabs.settings}</div>
            <div className="field">
              <label>{t.serverUrl}</label>
              <input
                className="input"
                value={cfg.baseUrl}
                onChange={(e) => updateCfg({ baseUrl: e.target.value })}
                placeholder="http://192.168.1.100:3000"
              />
            </div>
            <div className="field">
              <label>{t.apiKey}</label>
              <input
                className="input"
                type="password"
                value={cfg.apiKey}
                onChange={(e) => updateCfg({ apiKey: e.target.value })}
                placeholder="Optional Bearer token"
              />
            </div>
            <div className="field">
              <label>{t.language}</label>
              <select className="select" value={cfg.lang} onChange={(e) => updateCfg({ lang: e.target.value === "zh" ? "zh" : "en" })}>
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
        {(
          [
            ["overview", "🏠", t.tabs.overview],
            ["properties", "🏢", t.tabs.properties],
            ["rent", "💷", t.tabs.rent],
            ["reports", "📄", t.tabs.reports],
            ["settings", "⚙️", t.tabs.settings],
          ] as const
        ).map(([id, icon, label]) => (
          <button key={id} type="button" className={`tab-btn ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
            <span className="tab-icon">{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
