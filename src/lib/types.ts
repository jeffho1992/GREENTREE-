export type ID = string;

export interface Property {
  id: ID;
  name: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  postcode: string;
  propertyType: "house" | "flat" | "hmo" | "other";
  bedrooms: number;
  hasGas: boolean;
  licenceRequired: boolean;
  purchasePrice?: number;
  currentValue?: number;
  notes?: string;
  createdAt: string;
}

export type ReferencingStatus = "not_started" | "in_progress" | "passed" | "failed";

export interface Tenant {
  id: ID;
  name: string;
  email?: string;
  phone?: string;
  referencingStatus?: ReferencingStatus;
  creditCheckPassed?: boolean;
  affordabilityPassed?: boolean;
  previousLandlordRef?: boolean;
  guarantorName?: string;
  guarantorContact?: string;
  notes?: string;
  createdAt: string;
}

export type DepositScheme = "DPS" | "MyDeposits" | "TDS" | "other" | "none";

export interface RentReview {
  id: ID;
  previousRent: number;
  newRent: number;
  effectiveDate: string;
  noticeServedDate?: string;
  method: "section13" | "renewal" | "agreement";
  notes?: string;
}

export interface Tenancy {
  id: ID;
  propertyId: ID;
  tenantIds: ID[];
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  rentAmount: number; // GBP per period
  rentFrequency: "monthly" | "weekly";
  holdingDepositAmount?: number;
  holdingDepositPaidDate?: string;
  depositAmount?: number;
  depositReceivedDate?: string;
  depositScheme: DepositScheme;
  depositProtectedDate?: string;
  howToRentGiven: boolean;
  rightToRentChecked: boolean;
  breakClauseMonths?: number;
  petsAllowed?: boolean;
  billsIncluded?: boolean;
  customClauses?: string;
  landlordSignedDate?: string;
  tenantSignedDate?: string;
  moveInPackSentAt?: string;
  isPeriodic?: boolean;
  rentReviews?: RentReview[];
  status: "upcoming" | "active" | "ended";
  notes?: string;
  createdAt: string;
}

export type DocType =
  | "tenancy_agreement"
  | "gas_safety"
  | "epc"
  | "eicr"
  | "deposit_certificate"
  | "deposit_prescribed_info"
  | "how_to_rent"
  | "right_to_rent"
  | "inventory"
  | "alarm_test"
  | "licence"
  | "insurance"
  | "section_notice"
  | "legionella"
  | "pat"
  | "other";

export interface DocumentRec {
  id: ID;
  propertyId: ID;
  tenancyId?: ID;
  type: DocType;
  name: string;
  issueDate?: string;
  expiryDate?: string;
  fileName?: string; // file stored under data/uploads
  notes?: string;
  createdAt: string;
}

export interface RentPayment {
  id: ID;
  tenancyId: ID;
  dueDate: string; // YYYY-MM-DD
  amount: number;
  paidDate?: string;
  paidAmount?: number;
  method?: string;
  notes?: string;
}

export interface LandlordSettings {
  name: string;
  company?: string;
  address?: string;
  email?: string;
  phone?: string;
  bankDetails?: string;
}

export interface SmtpSettings {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export interface ReminderSettings {
  enabled: boolean;
  rentDueDaysBefore: number;
  rentOverdueEnabled: boolean;
  docExpiryDaysBefore: number;
  ccLandlord: boolean;
}

export interface AppSettings {
  landlord: LandlordSettings;
  smtp: SmtpSettings;
  reminders: ReminderSettings;
  apiKey?: string;
}

export type ReminderType = "rent_due" | "rent_overdue" | "doc_expiring" | "doc_expired" | "move_in_pack" | "test";

export interface ReminderLog {
  id: ID;
  type: ReminderType;
  refId?: ID; // rentPayment.id or document.id or tenancy.id
  recipient: string;
  subject: string;
  status: "sent" | "failed";
  error?: string;
  sentAt: string; // ISO timestamp
}

export type MaintenancePriority = "low" | "medium" | "high" | "emergency";
export type MaintenanceStatus = "open" | "quoted" | "in_progress" | "resolved";
export type MaintenanceCategory =
  | "plumbing"
  | "electrical"
  | "heating"
  | "appliances"
  | "structural"
  | "damp_mould"
  | "garden"
  | "other";

export interface MaintenanceTicket {
  id: ID;
  propertyId: ID;
  tenancyId?: ID;
  title: string;
  description?: string;
  category: MaintenanceCategory;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  contractorName?: string;
  contractorPhone?: string;
  estimatedCost?: number;
  actualCost?: number;
  reportedDate: string;
  resolvedDate?: string;
  linkedExpenseId?: ID;
  notes?: string;
}

export type ExpenseCategory =
  | "repairs"
  | "insurance"
  | "certificates"
  | "mortgage_interest"
  | "licence"
  | "management"
  | "utilities"
  | "other";

export interface Expense {
  id: ID;
  propertyId: ID;
  tenancyId?: ID;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  description: string;
  amount: number;
  vendor?: string;
  allowableForTax: boolean;
  receiptRef?: string;
}

export type InspectionType = "check_in" | "routine" | "check_out";
export type RoomCondition = "excellent" | "good" | "fair" | "poor";

export interface InspectionRoom {
  room: string;
  condition: RoomCondition;
  notes?: string;
}

export interface Inspection {
  id: ID;
  propertyId: ID;
  tenancyId?: ID;
  type: InspectionType;
  date: string; // YYYY-MM-DD
  inspector?: string;
  gasMeter?: string;
  electricMeter?: string;
  waterMeter?: string;
  keysHandedOver?: string;
  rooms: InspectionRoom[];
  overallNotes?: string;
  createdAt: string;
}

export interface DB {
  properties: Property[];
  tenants: Tenant[];
  tenancies: Tenancy[];
  documents: DocumentRec[];
  rentPayments: RentPayment[];
  settings: AppSettings;
  reminderLogs: ReminderLog[];
  maintenanceTickets: MaintenanceTicket[];
  expenses: Expense[];
  inspections: Inspection[];
}
