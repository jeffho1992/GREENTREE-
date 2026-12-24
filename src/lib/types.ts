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
  notes?: string;
  createdAt: string;
}

export interface Tenant {
  id: ID;
  name: string;
  email?: string;
  phone?: string;
  notes?: string;
  createdAt: string;
}

export type DepositScheme = "DPS" | "MyDeposits" | "TDS" | "other" | "none";

export interface Tenancy {
  id: ID;
  propertyId: ID;
  tenantIds: ID[];
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  rentAmount: number; // GBP per period
  rentFrequency: "monthly" | "weekly";
  depositAmount?: number;
  depositScheme: DepositScheme;
  depositProtectedDate?: string;
  howToRentGiven: boolean;
  rightToRentChecked: boolean;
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

export interface DB {
  properties: Property[];
  tenants: Tenant[];
  tenancies: Tenancy[];
  documents: DocumentRec[];
  rentPayments: RentPayment[];
}
