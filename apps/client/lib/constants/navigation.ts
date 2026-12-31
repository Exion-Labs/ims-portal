import type React from "react";
import {
  Banknote,
  BookOpen,
  Boxes,
  Building,
  Building2,
  CalendarClock,
  ClipboardCheck,
  Cpu,
  CreditCard,
  Factory,
  Hash,
  History,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Package,
  PackageMinus,
  PackagePlus,
  Palette,
  Plug,
  Receipt,
  Shield,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import type { SearchResultItem } from "@ims/api-client";

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  feature?: string;
  anyOfFeatures?: string[];
  permission?: string;
  children?: NavItem[];
}

export interface NavGroup {
  group: string;
  items: NavItem[];
}

export interface NavLeafItem {
  label: string;
  href: string;
  icon?: React.ComponentType<{ className?: string }>;
  feature?: string;
  anyOfFeatures?: string[];
  permission?: string;
}

export interface WorkspaceDomain {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Direct route for standalone top-level pages (e.g. Dashboard, Companies & Partners). */
  href?: string;
  /** Breadcrumb section label for standalone top-level pages. */
  section?: string;
  feature?: string;
  anyOfFeatures?: string[];
  permission?: string;
  /** Peer pages inside this domain folder. */
  items?: NavLeafItem[];
}

export interface QuickLinkItem extends SearchResultItem {
  feature?: string;
  anyOfFeatures?: string[];
  permission?: string;
}

export function isNavItemVisible(
  item: { feature?: string; anyOfFeatures?: string[]; permission?: string },
  hasFeature: (featureKey: string) => boolean,
  hasPermission: (permission: string) => boolean
): boolean {
  if (item.feature && !hasFeature(item.feature)) return false;
  if (item.anyOfFeatures && !item.anyOfFeatures.some((f) => hasFeature(f))) return false;
  if (item.permission && !hasPermission(item.permission)) return false;
  return true;
}

export const WORKSPACE_DOMAINS: WorkspaceDomain[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    section: "Overview",
    href: "/",
    icon: LayoutDashboard,
  },
  {
    id: "inventory",
    label: "Inventory",
    icon: Boxes,
    items: [
      { label: "Parts Catalog", href: "/parts", icon: Cpu, feature: "PARTS" },
      { label: "Stock & Locations", href: "/stock", icon: Boxes, feature: "STOCK" },
      { label: "Stock Transfers", href: "/transfers", icon: Truck, feature: "TRANSFERS" },
    ],
  },
  {
    id: "purchasing",
    label: "Purchasing",
    icon: ShoppingCart,
    items: [
      { label: "Purchase Orders", href: "/purchasing", icon: ShoppingCart, feature: "PURCHASING" },
      {
        label: "Supplier Returns (RTV)",
        href: "/purchasing/returns",
        icon: PackageMinus,
        feature: "PURCHASING",
      },
      { label: "Payables (AP)", href: "/purchasing/payables", icon: Banknote, feature: "ACCOUNTING", permission: "FINANCE:VIEW" },
    ],
  },
  {
    id: "sales",
    label: "Sales",
    icon: Package,
    items: [
      { label: "Sales Orders", href: "/sales", icon: Package, feature: "SALES" },
      { label: "Appointments", href: "/sales/appointments", icon: CalendarClock, feature: "APPOINTMENTS" },
      { label: "Receivables (AR)", href: "/sales/receivables", icon: Wallet, feature: "SALES" },
      {
        label: "Customer Returns (RMA)",
        href: "/sales/returns",
        icon: PackagePlus,
        feature: "RETURNS",
      },
    ],
  },
  {
    id: "finance",
    label: "Finance",
    icon: Landmark,
    items: [
      { label: "Reports", href: "/finance/reports", icon: BookOpen, feature: "ACCOUNTING", permission: "FINANCE:VIEW" },
      { label: "Cash & Bank", href: "/finance/cash", icon: Landmark, feature: "ACCOUNTING", permission: "FINANCE:VIEW" },
      { label: "Expenses", href: "/finance/expenses", icon: Receipt, feature: "ACCOUNTING", permission: "FINANCE:VIEW" },
    ],
  },
  {
    id: "manufacturing",
    label: "Manufacturing",
    icon: Factory,
    items: [
      {
        label: "Build Orders & BOM",
        href: "/manufacturing",
        icon: Factory,
        feature: "MANUFACTURING",
      },
    ],
  },
  {
    id: "companies",
    label: "Companies & Partners",
    section: "Partners",
    href: "/companies",
    icon: Building2,
    feature: "COMPANIES",
  },
];

export const NAV_GROUPS: NavGroup[] = WORKSPACE_DOMAINS.map((domain) => ({
  group: domain.section ?? domain.label,
  items: domain.items
    ? domain.items.map((item) => ({
        ...item,
        icon: item.icon ?? domain.icon,
      }))
    : [
        {
          label: domain.label,
          href: domain.href ?? "/",
          icon: domain.icon,
          feature: domain.feature,
          anyOfFeatures: domain.anyOfFeatures,
          permission: domain.permission,
        },
      ],
}));

/** Sidebar layout: every page is listed under its group. An empty group name shows no heading. */
export const SIDEBAR_GROUPS: NavGroup[] = [
  { group: "", items: NAV_GROUPS.filter((g) => g.group === "Overview").flatMap((g) => g.items) },
  ...NAV_GROUPS.filter((g) => ["Inventory", "Purchasing", "Sales", "Finance"].includes(g.group)),
  {
    group: "Production & Partners",
    items: NAV_GROUPS.filter((g) => ["Manufacturing", "Partners"].includes(g.group)).flatMap(
      (g) => g.items
    ),
  },
];

export const SETTINGS_GROUPS: NavGroup[] = [
  {
    group: "Workspace",
    items: [
      {
        label: "Organization",
        href: "/settings/organization",
        icon: Building,
        permission: "ADMIN:VIEW",
      },
      { label: "Plan & Features", href: "/settings/plan", icon: CreditCard },
      {
        label: "Reference Formats",
        href: "/settings/sequences",
        icon: Hash,
        permission: "ADMIN:VIEW",
      },
      { label: "Finance", href: "/settings/finance", icon: Landmark, feature: "ACCOUNTING", permission: "FINANCE:VIEW" },
    ],
  },
  {
    group: "Access & Security",
    items: [
      {
        label: "Users & Invitations",
        href: "/settings/users",
        icon: Users,
        permission: "ADMIN:VIEW",
      },
      {
        label: "Roles & Permissions",
        href: "/settings/roles",
        icon: Shield,
        permission: "ADMIN:VIEW",
      },
      {
        label: "API Tokens",
        href: "/settings/api-tokens",
        icon: KeyRound,
        feature: "API_ACCESS",
        permission: "ADMIN:VIEW",
      },
    ],
  },
  {
    group: "System",
    items: [
      {
        label: "Integrations",
        href: "/settings/integrations",
        icon: Plug,
        anyOfFeatures: ["CUSTOM_REPORTS", "WEBHOOKS", "REALTIME"],
        permission: "ADMIN:VIEW",
      },
      {
        label: "Audit Log",
        href: "/settings/audit-log",
        icon: History,
        permission: "ADMIN:VIEW",
      },
      {
        label: "Data Review",
        href: "/settings/data-review",
        icon: ClipboardCheck,
        permission: "FINANCE:VIEW",
      },
    ],
  },
  {
    group: "Personal",
    items: [{ label: "Appearance", href: "/settings/appearance", icon: Palette }],
  },
];

export const SETTINGS_NAV: NavItem[] = SETTINGS_GROUPS.flatMap((g) => g.items);

export const QUICK_LINKS: QuickLinkItem[] = [
  {
    category: "Navigation",
    id: "nav-dashboard",
    title: "Overview Dashboard",
    subtitle: "Tenant summary, KPIs, and quick actions",
    href: "/",
  },
  {
    category: "Inventory",
    id: "nav-parts",
    title: "Parts Catalog & Categories",
    subtitle: "Hierarchical ltree categories, parts, variants, revisions, and typed parameters",
    href: "/parts",
    feature: "PARTS",
  },
  {
    category: "Inventory",
    id: "nav-stock",
    title: "Warehouse Locations & Stock Engine",
    subtitle: "Storage bins, batches, serialized stock, transfers, and barcode scanner",
    href: "/stock",
    feature: "STOCK",
  },
  {
    category: "Inventory",
    id: "nav-transfers",
    title: "Stock Transfers",
    subtitle: "Inter-warehouse stock movements and dispatch",
    href: "/transfers",
    feature: "TRANSFERS",
  },
  {
    category: "Partners",
    id: "nav-companies",
    title: "Companies & Partners",
    subtitle: "Vendors, manufacturers, customers, pack-size SKUs, and exchange rates",
    href: "/companies",
    feature: "COMPANIES",
  },
  {
    category: "Purchasing",
    id: "nav-purchasing",
    title: "Purchase Orders & Receiving",
    subtitle: "Inbound supplier orders, tiered pricing, and warehouse receiving",
    href: "/purchasing",
    feature: "PURCHASING",
  },
  {
    category: "Purchasing",
    id: "nav-purchasing-returns",
    title: "Supplier Returns (RTV)",
    subtitle: "Return defective or excess stock back to suppliers",
    href: "/purchasing/returns",
    feature: "PURCHASING",
  },
  {
    category: "Manufacturing",
    id: "nav-manufacturing",
    title: "Manufacturing & Build Orders",
    subtitle: "BOM assemblies, stock allocation, build outputs, and serialized genealogy",
    href: "/manufacturing",
    feature: "MANUFACTURING",
  },
  {
    category: "Sales",
    id: "nav-sales",
    title: "Sales Orders & Shipments",
    subtitle: "Customer orders, stock allocations, and shipment dispatch",
    href: "/sales",
    feature: "SALES",
  },
  {
    category: "Sales",
    id: "nav-sales-appointments",
    title: "Appointments",
    subtitle: "Customer appointments, scheduling, attendance, and completion tracking",
    href: "/sales/appointments",
    feature: "APPOINTMENTS",
  },
  {
    category: "Sales",
    id: "nav-sales-receivables",
    title: "Receivables (AR) & Aging",
    subtitle: "Customer open balances, credit limits, and payment collection",
    href: "/sales/receivables",
    feature: "SALES",
  },
  {
    category: "Sales",
    id: "nav-sales-returns",
    title: "Customer Returns (RMA)",
    subtitle: "Customer return merchandise authorizations, credit notes, and restocking",
    href: "/sales/returns",
    feature: "RETURNS",
  },
  {
    category: "Purchasing",
    id: "nav-purchasing-payables",
    title: "Payables (AP)",
    subtitle: "Amounts owed to suppliers and unpaid expenses, by due date",
    href: "/purchasing/payables",
    feature: "ACCOUNTING",
    permission: "FINANCE:VIEW",
  },
  {
    category: "Finance",
    id: "nav-finance-reports",
    title: "Financial Reports",
    subtitle: "Profit and loss, balance sheet, cash flow, sales, and stock value",
    href: "/finance/reports",
    feature: "ACCOUNTING",
    permission: "FINANCE:VIEW",
  },
  {
    category: "Finance",
    id: "nav-finance-cash",
    title: "Cash & Bank",
    subtitle: "Account balances, transfers, loans, and owner money",
    href: "/finance/cash",
    feature: "ACCOUNTING",
    permission: "FINANCE:VIEW",
  },
  {
    category: "Finance",
    id: "nav-finance-expenses",
    title: "Expenses",
    subtitle: "Rent, salaries, transport, equipment, and other costs",
    href: "/finance/expenses",
    feature: "ACCOUNTING",
    permission: "FINANCE:VIEW",
  },
  {
    category: "Settings",
    id: "nav-finance-settings",
    title: "Finance Settings",
    subtitle: "Opening balances, closed periods, financial year, and seasons",
    href: "/settings/finance",
    feature: "ACCOUNTING",
    permission: "FINANCE:VIEW",
  },
  {
    category: "Settings",
    id: "nav-integrations",
    title: "Reports, Webhooks & Real-Time SSE",
    subtitle: "Custom PDF templates, HMAC webhooks, and live SSE event streams",
    href: "/settings/integrations",
    anyOfFeatures: ["CUSTOM_REPORTS", "WEBHOOKS", "REALTIME"],
    permission: "ADMIN:VIEW",
  },
  {
    category: "Settings",
    id: "nav-org",
    title: "Organization Settings",
    subtitle: "Name, base currency, timezone, and preferences",
    href: "/settings/organization",
    permission: "ADMIN:VIEW",
  },
  {
    category: "Settings",
    id: "nav-users",
    title: "Users & Invitations",
    subtitle: "Manage tenant users and role assignments",
    href: "/settings/users",
    permission: "ADMIN:VIEW",
  },
  {
    category: "Settings",
    id: "nav-roles",
    title: "Roles & Permissions",
    subtitle: "Configure granular RBAC permissions",
    href: "/settings/roles",
    permission: "ADMIN:VIEW",
  },
  {
    category: "Settings",
    id: "nav-tokens",
    title: "API Tokens",
    subtitle: "Programmatic REST API personal access tokens",
    href: "/settings/api-tokens",
    feature: "API_ACCESS",
    permission: "ADMIN:VIEW",
  },
  {
    category: "Settings",
    id: "nav-sequences",
    title: "Reference Sequences",
    subtitle: "PO-0001, BO-0001, SO-0001 numbering formats",
    href: "/settings/sequences",
    permission: "ADMIN:VIEW",
  },
  {
    category: "Settings",
    id: "nav-audit",
    title: "Audit Log",
    subtitle: "Immutable field-level before/after audit trail",
    href: "/settings/audit-log",
    permission: "ADMIN:VIEW",
  },
  {
    category: "Settings",
    id: "nav-data-review",
    title: "Data Review",
    subtitle: "Older orders, prices, and stock costs that need a decision",
    href: "/settings/data-review",
    permission: "FINANCE:VIEW",
  },
  {
    category: "Settings",
    id: "nav-plan",
    title: "Plan & Features",
    subtitle: "Active subscription plan, feature entitlements, and usage quotas",
    href: "/settings/plan",
  },
  {
    category: "Settings",
    id: "nav-appearance",
    title: "Appearance",
    subtitle: "Color theme and dark mode",
    href: "/settings/appearance",
  },
  {
    category: "Help",
    id: "nav-help",
    title: "User Guide & Documentation",
    subtitle: "Step-by-step instructions for every module in the system",
    href: "/help",
  },
];
