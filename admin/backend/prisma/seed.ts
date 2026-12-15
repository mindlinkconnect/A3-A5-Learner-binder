import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../src/platform/generated/prisma/client.js';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'admin123';
const adapter = new PrismaMariaDb(process.env.DATABASE_URL as string);
const prisma = new PrismaClient({ adapter });

// Idempotent: upserts the global (company_id = null) RBAC by natural key, never deletes.
const GROUPS = [
  { domain: 'admin', name: 'Admin', icon: 'Shield', show_app_switcher: true, is_selectable: false },
  { domain: 'mcp', name: 'MCP', icon: null, show_app_switcher: false, is_selectable: true },
  // Department apps: users pick the ones they need on signup (see DEPARTMENT_ROUTES).
  { domain: 'finance', name: 'Finance', icon: 'Landmark', show_app_switcher: false, is_selectable: true },
  { domain: 'sales', name: 'Sales', icon: 'TrendingUp', show_app_switcher: false, is_selectable: true },
  { domain: 'ops', name: 'Operations', icon: 'Boxes', show_app_switcher: false, is_selectable: true },
  { domain: 'hr', name: 'HR', icon: 'Users', show_app_switcher: false, is_selectable: true },
  { domain: 'pos', name: 'POS', icon: 'Store', show_app_switcher: false, is_selectable: true },
  { domain: 'office', name: 'Office', icon: 'FileText', show_app_switcher: false, is_selectable: true },
  { domain: 'binder', name: 'Binder', icon: 'BookOpen', show_app_switcher: false, is_selectable: true },
  // Families reach it only through a guardian invite from the Binder (src/modules/binder/family.ts): never offered at signup.
  { domain: 'family', name: 'Family', icon: 'House', show_app_switcher: false, is_selectable: false },
];
const DEPARTMENTS = ['finance', 'sales', 'ops', 'hr', 'pos', 'office', 'binder'];
const PERMISSIONS: [string, number][] = [
  ['Super Administrator', 100], ['Administrator', 90], ['Manager', 80],
  ['Supervisor', 70], ['Employee', 60], ['Read Only', 50],
];
// Guardians in the family app: a tier of its own that grants nothing but the family pages. Kept out of PERMISSIONS so
// no staff role (every department Owner gets all of PERMISSIONS) can hand it out.
const FAMILY_PERMISSION: [string, number] = ['Family', 10];
const ROLES: { name: string; group: string; is_default?: boolean; permissions: string[]; defaultPermission?: string }[] = [
  { name: 'System Administrator', group: 'admin', permissions: ['Super Administrator', 'Administrator'] },
  { name: 'Developer', group: 'admin', permissions: ['Super Administrator', 'Administrator'] },
  { name: 'Admin Company Owner', group: 'admin', permissions: [] },
  {
    name: 'Owner', group: 'mcp', is_default: true, defaultPermission: 'Administrator',
    permissions: ['Super Administrator', 'Administrator', 'Manager', 'Supervisor', 'Employee', 'Read Only'],
  },
  { name: 'Member', group: 'mcp', permissions: [] },
  // Each department app signs users up like App does: Owner (Administrator) by default, Member for invites.
  ...DEPARTMENTS.flatMap((group) => [
    { name: 'Owner', group, is_default: true, defaultPermission: 'Administrator', permissions: PERMISSIONS.map(([p]) => p) },
    { name: 'Member', group, permissions: [] },
  ]),
  // Given by an accepted guardian invite (src/modules/binder/family.ts), never at signup.
  { name: 'Guardian', group: 'family', permissions: ['Family'], defaultPermission: 'Family' },
];
// [group, parent code, code, name, path, icon, sort] — parents listed before children
type Route = [string, string | null, string, string, string | null, string, number];
const NAMES: Record<string, string> = {
  'kpi-dashboard': 'KPI Dashboard', 'budget-vs-actual': 'Budget vs Actual', 'revenue-and-expenses': 'Revenue & Expenses',
  'vendors-suppliers': 'Vendors & Suppliers', 'income-statement-p-and-l': 'Income Statement (P&L)', 'vat-sales-tax': 'VAT / Sales Tax',
  'chart-of-accounts': 'Chart of Accounts', bom: 'Bill of Materials', mrp: 'MRP', qc: 'Quality Control',
};
const title = (slug: string) => NAMES[slug] ?? slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const codeOf = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
// A sidebar section of pages under `base`; a page is its slug, or [slug, name] when the slug alone reads badly.
const menu = (group: string, code: string, name: string, icon: string, sort: number, base: string, pages: (string | [string, string])[]): Route[] => [
  [group, null, code, name, null, icon, sort],
  ...pages.map((p, i): Route => {
    const [slug, label] = typeof p === 'string' ? [p, title(p)] : p;
    return [group, code, `${code}_${codeOf(slug)}`, label, `${base}/${slug}`, icon, i + 1];
  }),
];
// Finance sections: [folder under /finance, name, icon, pages]
const FINANCE: [string, string, string, string[]][] = [
  ['dashboard', 'Dashboard', 'LayoutDashboard', ['financial-overview', 'kpi-dashboard', 'revenue-and-expenses', 'cash-position', 'budget-vs-actual']],
  ['general-ledger', 'General Ledger', 'BookOpen', ['ledger-inquiry', 'trial-balance', 'period-closing']],
  ['accounts-receivable-ar', 'Accounts Receivable', 'HandCoins', ['customers', 'customer-payments', 'credit-notes', 'collections', 'aging-report']],
  ['accounts-payable-ap', 'Accounts Payable', 'Receipt', ['vendors-suppliers', 'vendor-payments', 'debit-notes', 'aging-report']],
  ['banking-and-cash-management', 'Banking & Cash', 'Banknote', ['bank-accounts', 'bank-reconciliation', 'cash-accounts', 'cash-transfers', 'check-management']],
  ['expense-management', 'Expenses', 'Wallet', ['expense-claims', 'expense-approval', 'reimbursements', 'corporate-expenses']],
  ['revenue-management', 'Revenue', 'TrendingUp', ['revenue-recognition', 'deferred-revenue', 'recurring-billing']],
  ['budgeting', 'Budgeting', 'PiggyBank', ['budget-planning', 'budget-approval', 'budget-monitoring', 'forecasting']],
  ['fixed-assets', 'Fixed Assets', 'Building', ['asset-register', 'asset-acquisition', 'depreciation', 'asset-disposal', 'asset-reports']],
  ['tax-management', 'Tax', 'Percent', ['tax-codes', 'vat-sales-tax', 'withholding-tax', 'tax-filing', 'tax-reports']],
  ['multi-currency', 'Multi-Currency', 'Coins', ['currency-setup', 'exchange-rates', 'currency-revaluation']],
  ['period-end-closing', 'Period-End Closing', 'CalendarCheck', ['closing-checklist', 'month-end-closing', 'quarter-end-closing', 'year-end-closing']],
  ['financial-reports', 'Financial Reports', 'ChartColumn', ['balance-sheet', 'income-statement-p-and-l', 'cash-flow-statement', 'trial-balance', 'general-ledger-report', 'financial-analytics']],
  ['approvals', 'Approvals', 'CheckCheck', ['journal-entry-approval', 'payment-approval', 'expense-approval', 'budget-approval']],
  ['audit-and-compliance', 'Audit & Compliance', 'ShieldCheck', ['approval-history', 'compliance-reports', 'document-archive']],
  ['master-data-setup', 'Master Data', 'Settings2', ['fiscal-years', 'accounting-periods', 'cost-centers', 'profit-centers', 'payment-terms', 'tax-configuration']],
];
const DEPARTMENT_ROUTES: Route[] = [
  ...FINANCE.flatMap(([slug, name, icon, pages], i) => menu('finance', `FIN_${codeOf(slug)}`, name, icon, i + 1, `/finance/${slug}`, pages)),
  ...menu('finance', 'ACCOUNTING', 'Accounting', 'Calculator', FINANCE.length + 1, '/accounting', ['chart-of-accounts', 'journals', 'receivables', 'payables', 'taxes']),
  ['sales', null, 'SALES_HOME', 'Dashboard', '/sales', 'LayoutDashboard', 1],
  ...menu('sales', 'SALES', 'Sales', 'ShoppingCart', 2, '/sales', ['quotations', 'orders', 'invoices', 'returns', 'customers']),
  ...menu('sales', 'CRM', 'CRM', 'Handshake', 3, '/crm', ['leads', 'opportunities', 'activities', 'tickets']),
  ...menu('sales', 'ONLINE_SELLING', 'Online Selling', 'Store', 4, '/online_selling', ['storefront', 'catalog', 'orders']),
  ['ops', null, 'OPS_HOME', 'Dashboard', '/inventory', 'LayoutDashboard', 1],
  ...menu('ops', 'INVENTORY', 'Inventory', 'Boxes', 2, '/inventory', ['products', 'categories', 'stock', 'warehouses', 'transfers', 'adjustments', ['counts', 'Stock Counts'], ['ledger', 'Stock Ledger'], 'qc', 'waste', 'pharmacy', 'analytics', 'branch-orders']),
  ...menu('ops', 'PURCHASING', 'Purchasing', 'ClipboardList', 3, '/procurement', ['requisitions', ['orders', 'Purchase Orders'], ['suggested', 'Suggested Orders'], 'receiving', 'suppliers']),
  ...menu('ops', 'MANUFACTURING', 'Manufacturing', 'Factory', 4, '/manufacturing', ['bom', 'work-centers', 'work-orders', 'production', 'mrp']),
  ...menu('ops', 'LOGISTICS', 'Logistics', 'Truck', 5, '/logistics', ['shipments', 'deliveries', ['runs', 'Delivery Runs'], 'drivers', 'fleet']),
  ['hr', null, 'HR_HOME', 'Dashboard', '/human_resources', 'LayoutDashboard', 1],
  ['hr', null, 'HR_EMPLOYEES', 'Employees', '/human_resources/employees', 'Users', 2],
  ['hr', null, 'HR_ATTENDANCE', 'Attendance', '/human_resources/attendance', 'Clock', 3],
  ['hr', null, 'HR_LEAVE', 'Leave', '/human_resources/leave', 'CalendarDays', 4],
  ['hr', null, 'HR_PAYROLL', 'Payroll', '/human_resources/payroll', 'Banknote', 5],
  ['hr', null, 'HR_RECRUITMENT', 'Recruitment', '/human_resources/recruitment', 'UserPlus', 6],
  ['hr', null, 'HR_LOANS', 'Loans', '/human_resources/loans', 'HandCoins', 7],
  ['hr', null, 'HR_ADJUSTMENTS', 'Adjustments', '/human_resources/adjustments', 'SlidersHorizontal', 8],
  ['hr', null, 'HR_SERVICE_CHARGE', 'Service charge', '/human_resources/service-charge', 'Percent', 9],
  ['hr', null, 'HR_REPORTS', 'Reports', '/human_resources/reports', 'FileText', 10],
  ['hr', null, 'HR_SETTINGS', 'Settings', '/human_resources/settings', 'Settings', 11],
  ['hr', null, 'HR_ME', 'My HR', '/human_resources/me', 'UserRound', 12],
  ['pos', null, 'POS_TODAY', 'Today', '/pos/today', 'Gauge', 0],
  ['pos', null, 'POS_TERMINAL', 'Terminal', '/pos', 'MonitorSmartphone', 1],
  ['pos', null, 'POS_SESSIONS', 'Sessions', '/pos/sessions', 'Clock', 2],
  ['pos', null, 'POS_RECEIPTS', 'Receipts', '/pos/receipts', 'Receipt', 3],
  ['pos', null, 'POS_MENU_ENGINEERING', 'Menu Engineering', '/pos/menu-engineering', 'ChefHat', 4],
  ['pos', null, 'POS_DISPLAY', 'Customer Display', '/pos/display', 'Monitor', 5],
  ['pos', null, 'POS_KITCHEN', 'Kitchen Display', '/pos/kitchen', 'CookingPot', 6],
  ['pos', null, 'POS_SETUP', 'Restaurant Setup', '/pos/setup', 'Settings2', 7],
  ['pos', null, 'POS_INSIGHTS', 'Table Insights', '/pos/insights', 'Activity', 8],
  ['pos', null, 'POS_DRIVER', 'Driver', '/pos/driver', 'Bike', 9],
  ['pos', null, 'POS_COMMISSARY', 'Commissary Orders', '/pos/commissary', 'PackageOpen', 10],
  ['pos', null, 'POS_ALERTS', 'Alerts', '/pos/alerts', 'ShieldAlert', 11],
  ['pos', null, 'POS_SUPPLIES', 'Order Supplies', '/pos/supplies', 'PackagePlus', 12],
  ['pos', null, 'POS_AI_WORKER', 'AI Worker', '/pos/ai-worker', 'Bot', 13],
  ['ops', null, 'OPS_AI_WORKER', 'AI Worker', '/inventory/ai-worker', 'Bot', 9],
  ['hr', null, 'HR_AI_WORKER', 'AI Worker', '/human_resources/ai-worker', 'Bot', 20],
  ['finance', null, 'FIN_AI_WORKER', 'AI Worker', '/finance/ai-worker', 'Bot', 90],
  ['sales', null, 'SALES_AI_WORKER', 'AI Worker', '/sales/ai-worker', 'Bot', 9],
  ...menu('office', 'DOCUMENTS', 'Documents', 'FileText', 1, '/documents', ['library', 'approvals']),
  ...menu('office', 'WORKFLOW', 'Workflow', 'Workflow', 2, '/workflow', ['definitions', 'approvals']),
  // The Education Binder (docs/binder/README.md): the OLPMC web app. Schools & Sites is the Admin Locations page,
  // so company admins manage schools there.
  ['binder', null, 'BINDER_HOME', 'Today', '/binder', 'House', 0],
  ['binder', null, 'BINDER_LEARNERS', 'Learners', '/binder/learners', 'Users', 1],
  ['binder', null, 'BINDER_CLASSES', 'Classes', '/binder/classes', 'GraduationCap', 2],
  ['binder', null, 'BINDER_OBSERVATIONS', 'Observations', '/binder/observations', 'ClipboardCheck', 3],
  ['binder', null, 'BINDER_QUARTERS', 'Quarters', '/binder/quarters', 'CalendarRange', 4],
  ['binder', null, 'BINDER_PORTFOLIO', 'Portfolio', '/binder/portfolio', 'Images', 5],
  ['binder', null, 'BINDER_KID', 'Kid mode', '/binder/kid', 'Smile', 6],
  ['binder', null, 'BINDER_RECORDS', 'Records', '/binder/records', 'ShieldAlert', 7],
  ['binder', null, 'BINDER_MLCAT', 'MLCAT & consent', '/binder/mlcat', 'ClipboardList', 7],
  ['binder', null, 'BINDER_STAFF', 'Staff & roles', '/binder/staff', 'UserCog', 8],
  ['binder', null, 'BINDER_CONFERENCES', 'Conferences', '/binder/conferences', 'CalendarClock', 6],
  ['binder', null, 'BINDER_PRIVACY', 'Privacy requests', '/binder/privacy', 'FileLock', 9],
  ['binder', null, 'BINDER_PACING', 'Pacing', '/binder/pacing', 'CalendarDays', 3],
  ['binder', null, 'BINDER_CURRICULUM', 'Curriculum', '/binder/curriculum', 'BookOpen', 8],
  ['binder', null, 'BINDER_REPORTS', 'Reports', '/binder/reports', 'FileText', 5],
  ['binder', null, 'BINDER_CE', 'CE modules', '/binder/ce', 'Award', 10],
  ['binder', null, 'BINDER_HELP', 'Help', '/binder/help', 'LifeBuoy', 11],
  ['binder', null, 'BINDER_SETTINGS', 'Settings', '/binder/settings', 'Settings', 12],
  ['binder', null, 'BINDER_SCHOOLS', 'Schools & Sites', '/organization/locations', 'MapPin', 9],
];
const ROUTES: Route[] = [
  ['admin', null, 'SECURITY_MODULE', 'Security', null, 'Shield', 1],
  ['admin', 'SECURITY_MODULE', 'SECURITY_USERS', 'Users', '/security/users', 'Users', 1],
  ['admin', 'SECURITY_MODULE', 'SECURITY_ROLES', 'Roles And Permission', '/security/roles', 'ShieldAlert', 2],
  ['admin', 'SECURITY_MODULE', 'SECURITY_ROUTES', 'Routes', '/security/routes', 'Route', 3],
  ['admin', 'SECURITY_MODULE', 'SECURITY_AUDIT', 'Audit Logs', '/security/audit', 'Activity', 4],
  ['admin', 'SECURITY_MODULE', 'SECURITY_SUPPORT', 'Customer Support', '/security/customer_support', 'headset', 7],
  ['admin', null, 'ORG_MODULE', 'Organization', null, 'Building2', 2],
  ['admin', 'ORG_MODULE', 'ORG_DEPARTMENTS', 'Departments', '/organization/departments', 'Network', 1],
  ['admin', 'ORG_MODULE', 'ORG_COMPANIES', 'Companies', '/organization/companies', 'Building', 2],
  ['admin', 'ORG_MODULE', 'ORG_TENANTS', 'Tenants', '/organization/tenants', 'Layers', 3],
  ['admin', 'ORG_MODULE', 'ORG_LOCATIONS', 'Locations', '/organization/locations', 'MapPin', 4],
  // Platform settings (Super Administrator only, enforced in modules/adminsettings and modules/email). /settings/setup stays route-less: every app's companies use it.
  ['admin', null, 'SETTINGS_MODULE', 'Settings', null, 'Settings', 4],
  // Platform defaults, e.g. the timezone new companies start with (src/modules/adminsettings).
  ['admin', 'SETTINGS_MODULE', 'SETTINGS_GENERAL', 'General', '/settings/general', 'SlidersHorizontal', 0],
  ['admin', 'SETTINGS_MODULE', 'SETTINGS_SECURITY', 'Auth Policy', '/settings/security', 'LockKeyhole', 1],
  ['admin', 'SETTINGS_MODULE', 'SETTINGS_OAUTH', 'OAuth Providers', '/settings/oauth', 'KeyRound', 2],
  ['admin', 'SETTINGS_MODULE', 'SETTINGS_CAPTCHA', 'Captcha', '/settings/captcha', 'ShieldCheck', 3],
  ['admin', 'SETTINGS_MODULE', 'SETTINGS_EMAIL', 'Email', '/settings/email', 'Mail', 4],
  ['admin', 'SETTINGS_MODULE', 'SETTINGS_INTEGRATIONS', 'Integrations', '/settings/integrations', 'Blocks', 5],
  ['admin', 'SETTINGS_MODULE', 'SETTINGS_SUPPORT', 'Customer Support', '/settings/customer-support', 'Headset', 8],
  ['admin', null, 'PROVIDER_LLM', 'Proxy', null, 'Waypoints', 3],
  ['admin', 'PROVIDER_LLM', 'PROXY_LIMIT', 'Usage Limit', '/proxy/usage_limit', 'Infinity', 1],
  ['admin', 'PROVIDER_LLM', 'PROXY_PROVIDER', 'Providers', '/proxy/provider', 'Brain', 2],
  ['admin', 'PROVIDER_LLM', 'PROXY_COMBO', 'Combo', '/proxy/combo', 'Combine', 3],
  ['admin', 'PROVIDER_LLM', 'PROXY_PROVIDER_QUOTA', 'Providers Quota', '/proxy/provider_quota', 'Kanban', 16],
  ['admin', 'PROVIDER_LLM', 'PROXY_API_KEYS', 'API Keys', '/proxy/api_keys', 'Key', 17],
  ['admin', null, 'AGENTIC', 'Agentic Feature', null, 'Bot', 18],
  ['admin', 'AGENTIC', 'AGENTIC_SKILL', 'Skills', '/agentic/skills', 'Cpu', 19],
  ['admin', 'AGENTIC', 'AGENTIC_PLUGIN', 'Plugins', '/agentic/plugins', 'Plug', 20],
  ['admin', 'AGENTIC', 'AGENTIC_MEMORY', 'Memory', '/agentic/memory', 'Database', 21],
  ['mcp', null, 'Dashboard', 'Dashboard', '/dashboard', 'Layout-Dashboard', 1],
  ['mcp', null, 'MEMBER', 'Member', '/mcp/member', 'users', 1],
  ['mcp', null, 'INSTANCE', 'Instance', null, 'cloud-upload', 1],
  ['mcp', 'INSTANCE', 'INSTANCE_DATABASE', 'Database', '/mcp/instance/database', 'database', 2],
  ['mcp', 'INSTANCE', 'INSTANCE_API', 'API Instance', '/mcp/instance/api', 'arrow-big-up', 3],
  ['mcp', 'INSTANCE', 'INSTANCE_WEBHOOK', 'Web Hook', '/mcp/instance/webhook', 'webhook', 4],
  ['mcp', 'INSTANCE', 'INSTANCE_SEVER_SIDE_EVENT', 'Server Side Event', '/mcp/instance/server_side_event', 'ship-wheel', 5],
  ['mcp', 'INSTANCE', 'INSTANCE_API_KEY', 'API Key', '/mcp/instance/api_key', 'key', 6],
  ['mcp', 'INSTANCE', 'INSTANCE_MONITOR', 'Site Health', '/mcp/instance/monitor', 'heart-pulse', 7],
  ['mcp', 'INSTANCE', 'INSTANCE_SECURITY', 'Security', '/mcp/instance/security', 'shield-alert', 10],
  ['mcp', null, 'PLAN', 'Upgrade Plan', '/mcp/plan', 'shopping-cart', 8],
  ['mcp', 'INSTANCE', 'INSTANCE_SDK', 'Software Development Kit', '/mcp/instance/sdk', 'app-window', 9],
  ['mcp', 'INSTANCE', 'INSTANCE_MCP', 'Model Context Protocol', '/mcp/instance/mcp', 'bot-message-square', 11],
  ['mcp', null, 'PLAY_GROUND', 'Play Ground', '/mcp/play_ground', 'Bot', 12],
  ...DEPARTMENT_ROUTES,
  // The family app (mockup #53-55, #42): one parent's children only.
  ['family', null, 'FAMILY_HOME', 'My children', '/family', 'House', 1],
  ['family', null, 'FAMILY_CALENDAR', 'Calendar', '/family/calendar', 'CalendarDays', 2],
  ['family', null, 'FAMILY_FORMS', 'Forms', '/family/forms', 'FileSignature', 3],
  ['family', null, 'FAMILY_PRIVACY', 'Privacy & data', '/family/privacy', 'ShieldCheck', 4],
];
if (new Set(ROUTES.map((r) => r[2])).size !== ROUTES.length) throw new Error('Duplicate route_code in ROUTES');
// flags per route: c=create r=read u=update d=delete a=archive $=paid
const grant = (codes: string[], flags: string) => Object.fromEntries(codes.map((c) => [c, flags]));
const CORE = ['SECURITY_MODULE', 'SECURITY_USERS', 'SECURITY_ROLES', 'SECURITY_ROUTES', 'SECURITY_AUDIT', 'ORG_MODULE', 'ORG_DEPARTMENTS', 'ORG_COMPANIES', 'ORG_LOCATIONS'];
const PROXY = ['PROVIDER_LLM', 'PROXY_LIMIT', 'PROXY_PROVIDER', 'PROXY_COMBO', 'PROXY_PROVIDER_QUOTA', 'PROXY_API_KEYS'];
const INSTANCE_PAID = ['INSTANCE_DATABASE', 'INSTANCE_API', 'INSTANCE_WEBHOOK', 'INSTANCE_SEVER_SIDE_EVENT', 'INSTANCE_API_KEY'];
const PLATFORM_ONLY = ['ORG_TENANTS', ...ROUTES.filter((r) => r[2].startsWith('SETTINGS_')).map((r) => r[2])];
const ACCESS: Record<string, Record<string, string>> = {
  'Super Administrator': {
    ...grant([...CORE, ...PROXY, ...INSTANCE_PAID, 'SECURITY_SUPPORT', 'AGENTIC_SKILL', 'AGENTIC_PLUGIN', 'AGENTIC_MEMORY', 'MEMBER', 'INSTANCE_MONITOR', 'INSTANCE_SECURITY'], 'cruda'),
    ...grant(['Dashboard', 'PLAN', 'PLAY_GROUND', 'INSTANCE_MCP', 'INSTANCE_SDK', ...PLATFORM_ONLY], 'cruda'),
    AGENTIC: 'r', INSTANCE: 'r',
  },
  'Administrator': {
    ...grant(CORE, 'crua'),
    ...grant([...INSTANCE_PAID, 'INSTANCE_SDK'], 'cruda$'),
    ...grant(['Dashboard', 'MEMBER', 'PLAN', 'PLAY_GROUND', 'INSTANCE_MCP', 'INSTANCE_MONITOR', 'INSTANCE_SECURITY'], 'cruda'),
    INSTANCE: 'r',
  },
  'Manager': grant(CORE, 'crua'),
  'Supervisor': { ...grant(CORE, 'cru'), SECURITY_MODULE: 'ru' },
  'Employee': { ...grant(CORE, 'r'), SECURITY_USERS: 'cr' },
  'Read Only': grant(CORE, 'r'),
};
// Department apps: tiers only, the same on every page.
const DEPARTMENT_FLAGS: Record<string, string> = {
  'Super Administrator': 'cruda', 'Administrator': 'cruda', 'Manager': 'crua', 'Supervisor': 'cru', 'Employee': 'cr', 'Read Only': 'r',
};
for (const [perm, flags] of Object.entries(DEPARTMENT_FLAGS)) Object.assign(ACCESS[perm], grant(DEPARTMENT_ROUTES.map((r) => r[2]), flags));
// Waiters run table orders (add, send to kitchen, take payment) and mark dishes ready. Voiding what the kitchen has
// started still needs a manager (modules/pos/restaurant.ts), and discounts over the limit need one too (discounts.ts).
// Drivers mark their deliveries on the way, delivered or failed (/pos/driver).
Object.assign(ACCESS.Employee, grant(['POS_TERMINAL', 'POS_KITCHEN', 'POS_DRIVER'], 'cru'));
// Binder quarters (close, counts, scoring rules) are rank 80-90 work, so only managers and up see the page.
for (const perm of ['Supervisor', 'Employee', 'Read Only']) delete ACCESS[perm].BINDER_QUARTERS;
// Staff & roles: school roles (rank 90) and emergency-access reviews (rank 80) only.
for (const perm of ['Supervisor', 'Employee', 'Read Only']) delete ACCESS[perm].BINDER_STAFF;
// HR (src/modules/hr): HR officers (Manager, rank 80+) run it, supervisors approve leave and schedules, and everyone has
// their own page (My HR). Taken grants are written as no access, so re-seeding also revokes them.
const HR_OFFICER = ['HR_EMPLOYEES', 'HR_PAYROLL', 'HR_LOANS', 'HR_ADJUSTMENTS', 'HR_SERVICE_CHARGE', 'HR_REPORTS', 'HR_SETTINGS'];
for (const perm of ['Supervisor', 'Employee', 'Read Only']) for (const code of HR_OFFICER) ACCESS[perm][code] = '';
for (const perm of ['Employee', 'Read Only']) for (const code of ['HR_HOME', 'HR_ATTENDANCE', 'HR_LEAVE', 'HR_RECRUITMENT']) ACCESS[perm][code] = '';
// POS by job: cashiers, waiters, kitchen staff and drivers (Employee) work the till, the kitchen screen, the customer
// display and deliveries, and look up receipts to reprint them; supervisors (shift leads) also run the shifts (X/Z) and
// read table insights; managers set the restaurant up and read menu engineering. Read Only (an owner's viewer or an
// auditor) gets the reports. The server keeps its own limits on top (refunds, setup and fiscal need rank 70+).
const POS_CODES = DEPARTMENT_ROUTES.filter((r) => r[0] === 'pos').map((r) => r[2]);
const POS_BY_TIER: Record<string, Record<string, string>> = {
  'Supervisor': { POS_TERMINAL: 'cru', POS_SESSIONS: 'cru', POS_RECEIPTS: 'cru', POS_DISPLAY: 'r', POS_KITCHEN: 'cru', POS_DRIVER: 'cru', POS_INSIGHTS: 'r', POS_COMMISSARY: 'cru', POS_TODAY: 'r', POS_SUPPLIES: 'r' },
  'Employee': { POS_TERMINAL: 'cru', POS_RECEIPTS: 'r', POS_DISPLAY: 'r', POS_KITCHEN: 'cru', POS_DRIVER: 'cru' },
  'Read Only': { POS_SESSIONS: 'r', POS_RECEIPTS: 'r', POS_MENU_ENGINEERING: 'r', POS_INSIGHTS: 'r', POS_TODAY: 'r', POS_ALERTS: 'r', POS_SUPPLIES: 'r' },
};
for (const [perm, pages] of Object.entries(POS_BY_TIER)) for (const code of POS_CODES) ACCESS[perm][code] = pages[code] ?? '';
// Sales reps (Employee) work their own leads and deals: they move statuses and stages, not just add (CRM pages);
// reassigning a lead or deal to another rep stays with sales leads (rank 70, in the resolver).
for (const code of DEPARTMENT_ROUTES.filter((r) => r[2] === 'CRM' || r[1] === 'CRM').map((r) => r[2])) ACCESS.Employee[code] = code === 'CRM' ? 'r' : 'cru';
// Finance by job: staff (Employee) file their own expense claims; bookkeepers (Supervisor) run the day to day
// (receivables, payables, bank and cash, expenses, revenue) and read the ledger and reports, while closing periods,
// approvals, tax, assets, budgets, currencies, master data and the chart stay with Manager and up. Read Only: the
// dashboards and financial reports. A section is granted read with any page under it, or the menu can't show the page.
const FIN_ROUTES = DEPARTMENT_ROUTES.filter((r) => r[0] === 'finance');
const finPages = (sections: string[], flags: string, except: string[] = []) => {
  const out: Record<string, string> = {};
  for (const [, parent, code] of FIN_ROUTES) {
    const section = parent ?? code;
    if (!sections.includes(section) || except.includes(code)) continue;
    out[code] = parent ? flags : 'r';
  }
  return out;
};
const FIN_BY_TIER: Record<string, Record<string, string>> = {
  'Supervisor': {
    ...finPages(['FIN_DASHBOARD', 'FIN_ACCOUNTS_RECEIVABLE_AR', 'FIN_ACCOUNTS_PAYABLE_AP', 'FIN_BANKING_AND_CASH_MANAGEMENT', 'FIN_EXPENSE_MANAGEMENT', 'FIN_REVENUE_MANAGEMENT'], 'cru', ['FIN_EXPENSE_MANAGEMENT_EXPENSE_APPROVAL']),
    ...finPages(['FIN_GENERAL_LEDGER'], 'r', ['FIN_GENERAL_LEDGER_PERIOD_CLOSING']),
    ...finPages(['FIN_FINANCIAL_REPORTS'], 'r'),
  },
  'Employee': { FIN_EXPENSE_MANAGEMENT: 'r', FIN_EXPENSE_MANAGEMENT_EXPENSE_CLAIMS: 'cr' },
  'Read Only': { ...finPages(['FIN_DASHBOARD'], 'r'), ...finPages(['FIN_FINANCIAL_REPORTS'], 'r') },
};
for (const [perm, pages] of Object.entries(FIN_BY_TIER)) for (const [, , code] of FIN_ROUTES) ACCESS[perm][code] = pages[code] ?? '';
// Guardians: the family pages only. Staff who are also a child's guardian use them too; they only ever show the children
// someone is linked to (src/modules/binder/family.ts), so the staff tiers' grant shows nothing else.
const FAMILY_CODES = ['FAMILY_HOME', 'FAMILY_CALENDAR', 'FAMILY_FORMS', 'FAMILY_PRIVACY'];
ACCESS.Family = grant(FAMILY_CODES, 'cru');
for (const perm of Object.keys(DEPARTMENT_FLAGS)) Object.assign(ACCESS[perm], grant(FAMILY_CODES, 'cru'));
// Each app's AI worker: managers and up set it up; owners' read-only viewers can read its runs; staff don't see it
for (const code of ['POS_AI_WORKER', 'OPS_AI_WORKER', 'HR_AI_WORKER', 'FIN_AI_WORKER', 'SALES_AI_WORKER']) {
  for (const perm of ['Supervisor', 'Employee']) ACCESS[perm][code] = '';
  ACCESS['Read Only'][code] = 'r';
}

async function main() {
  console.log('Start seeding...');
  const groupIds: Record<string, string> = {};
  for (const { domain, ...data } of GROUPS) {
    groupIds[domain] = (await prisma.securityGroup.upsert({
      where: { domain }, update: data, create: { domain, ...data },
    })).id;
  }

  const permGroupId = ((await prisma.securityPermissionGroup.findFirst({ where: { name: 'Admin', company_id: null } }))
    ?? await prisma.securityPermissionGroup.create({ data: { name: 'Admin' } })).id;
  const permIds: Record<string, string> = {};
  for (const [name, hierarchy_rank] of [...PERMISSIONS, FAMILY_PERMISSION]) {
    const existing = await prisma.securityPermission.findFirst({ where: { name, company_id: null } });
    permIds[name] = existing
      ? (await prisma.securityPermission.update({ where: { id: existing.id }, data: { hierarchy_rank, is_active: true } })).id
      : (await prisma.securityPermission.create({ data: { name, hierarchy_rank, permission_group_id: permGroupId } })).id;
  }

  const roleIds: Record<string, string> = {};
  for (const role of ROLES) {
    const data = { name: role.name, group_id: groupIds[role.group], is_default: role.is_default ?? false, is_active: true };
    // Role names repeat across groups (every app has an Owner), so a role is its name within its group.
    const existing = await prisma.securityRole.findFirst({ where: { name: role.name, group_id: data.group_id, company_id: null } });
    const roleId = existing
      ? (await prisma.securityRole.update({ where: { id: existing.id }, data })).id
      : (await prisma.securityRole.create({ data })).id;
    roleIds[role.name] = roleId;
    for (const perm of role.permissions) {
      const is_default = perm === role.defaultPermission;
      await prisma.securityPermissionRole.upsert({
        where: { permission_id_role_id: { permission_id: permIds[perm], role_id: roleId } },
        update: { is_default },
        create: { permission_id: permIds[perm], role_id: roleId, is_default },
      });
    }
  }
  console.log(`Upserted ${GROUPS.length} groups, ${PERMISSIONS.length} permissions, ${ROLES.length} roles`);

  const routeIds: Record<string, string> = {};
  for (const [group, parent, route_code, name, route_path, icon, sort_order] of ROUTES) {
    const data = { group_id: groupIds[group], parent_id: parent ? routeIds[parent] : null, route_code, name, route_path, icon, sort_order, is_active: true };
    const existing = await prisma.securityRoute.findFirst({ where: { route_code } });
    // An existing route keeps its group: an admin may have moved it or renamed its group's domain (re-seeding must not empty a menu).
    const { group_id, ...kept } = data;
    routeIds[route_code] = existing
      ? (await prisma.securityRoute.update({ where: { id: existing.id }, data: kept })).id
      : (await prisma.securityRoute.create({ data })).id;
  }
  // Retired pages: Email moved from Security and replaced Mailer (both now /settings/email); Website and Site Links had no backend.
  await prisma.securityRoute.updateMany({ where: { route_code: { in: ['SECURITY_EMAIL', 'SECURITY_INVITATIONS', 'SETTINGS_MAILER', 'SETTINGS_WEBSITE', 'SETTINGS_LINKS'] } }, data: { is_active: false } });
  // The therapy app was rebuilt as the Education Binder; its family app now belongs to the Binder.
  await prisma.securityRoute.updateMany({ where: { route_code: { startsWith: 'THERAPY_' } }, data: { is_active: false } });
  await prisma.securityGroup.updateMany({ where: { domain: 'therapy' }, data: { is_active: false } });
  await prisma.securityGroup.updateMany({ where: { domain: 'family' }, data: { is_active: true } });
  await prisma.securityRoute.updateMany({ where: { route_code: { in: ['FAMILY_HOME', 'FAMILY_CALENDAR', 'FAMILY_FORMS', 'FAMILY_PRIVACY'] } }, data: { is_active: true } });
  // Accounts still on the retired Therapy app move to the Binder with the same role name, so nobody lands on a
  // switched-off app. Family (guardian) accounts are never moved into a staff app: their app-switcher rows just go.
  const retired = await prisma.securityGroup.findMany({ where: { domain: 'therapy' }, select: { id: true, domain: true } });
  const binderRole = async (name: string) => (await prisma.securityRole.findFirst({ where: { group_id: groupIds.binder, name, company_id: null }, select: { id: true } }))?.id;
  for (const g of retired) {
    if (g.domain === 'therapy') {
      for (const u of await prisma.user.findMany({ where: { role: { group_id: g.id } }, select: { id: true, role: { select: { name: true } } } })) {
        const role_id = await binderRole(u.role?.name ?? 'Member') ?? await binderRole('Member');
        if (role_id) await prisma.user.update({ where: { id: u.id }, data: { role_id } });
      }
      for (const row of await prisma.userGroupRole.findMany({ where: { group_id: g.id }, select: { user_id: true, permission_id: true, role: { select: { name: true } } } })) {
        const onBinder = await prisma.user.count({ where: { id: row.user_id, role: { group_id: groupIds.binder } } })
          || await prisma.userGroupRole.count({ where: { user_id: row.user_id, group_id: groupIds.binder } });
        const role_id = await binderRole(row.role?.name ?? 'Member') ?? await binderRole('Member');
        if (!onBinder && role_id) await prisma.userGroupRole.create({ data: { user_id: row.user_id, group_id: groupIds.binder, role_id, permission_id: row.permission_id } });
      }
    }
    await prisma.userGroupRole.deleteMany({ where: { group_id: g.id } });
  }
  console.log(`Upserted ${ROUTES.length} routes`);

  let grants = 0;
  for (const [perm, routes] of Object.entries(ACCESS)) {
    for (const [code, f] of Object.entries(routes)) {
      const flags = {
        can_create: f.includes('c'), can_read: f.includes('r'), can_update: f.includes('u'),
        can_delete: f.includes('d'), can_archive: f.includes('a'), is_paid: f.includes('$'),
      };
      const key = { permission_id: permIds[perm], route_id: routeIds[code], company_id: null };
      const existing = await prisma.securityAccessPermission.findFirst({ where: key, select: { id: true } });
      if (existing) await prisma.securityAccessPermission.update({ where: { id: existing.id }, data: flags });
      else await prisma.securityAccessPermission.create({ data: { ...key, ...flags } });
      grants++;
    }
  }
  console.log(`Upserted ${grants} access permissions`);

  // Password is only set on create, so re-seeding never resets it.
  const admin = { permission_id: permIds['Super Administrator'], role_id: roleIds['System Administrator'] };
  await prisma.user.upsert({
    where: { email: 'admin@workstation.local' },
    update: admin,
    create: {
      ...admin,
      email: 'admin@workstation.local',
      username: 'admin',
      first_name: 'Super',
      last_name: 'Admin',
      email_verified: true,
      password: await bcrypt.hash(ADMIN_PASSWORD, 10),
    },
  });
  console.log('Upserted admin account admin@workstation.local');

  for (const provider of ['google', 'github', 'facebook'] as const) {
    await prisma.oAuthProvider.upsert({ where: { provider }, update: { enabled: true }, create: { provider, enabled: true } });
  }
  console.log('Seeding finished.');
}
main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
