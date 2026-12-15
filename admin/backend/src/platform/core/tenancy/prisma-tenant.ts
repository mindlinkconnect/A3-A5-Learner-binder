import prisma from '../../lib/prisma.js';
import { getOrgContext } from './context.js';
// The company is the tenant (tenant_id = company id); Company and Department are scoped by the platform itself.
const TENANT_SCOPED = new Set<string>([
    'NumberSequence',
    'UnitOfMeasure',
    'ProductCategory',
    'Product',
    'ProductVariant',
    'ProductBundleItem',
    'Supplier',
    'Customer',
    'Warehouse',
    'WarehouseZone',
    'WarehouseRack',
    'WarehouseShelf',
    'WarehouseBin',
    'WorkflowDefinition',
    'WorkflowStep',
    'WorkflowInstance',
    'WorkflowAction',
    'InventoryLot',
    'InventoryLedger',
    'StockLevel',
    'StockAdjustment',
    'StockAdjustmentLine',
    'StockTransfer',
    'StockTransferLine',
    'InventoryCostLayer',
    'InventorySerial',
    'CycleCount',
    'CycleCountLine',
    'StockWaste',
    'StockWasteLine',
    'PurchaseRequisition',
    'PurchaseRequisitionLine',
    'PurchaseOrder',
    'PurchaseOrderLine',
    'GoodsReceipt',
    'GoodsReceiptLine',
    'SalesQuotation',
    'SalesQuotationLine',
    'SalesOrder',
    'SalesOrderLine',
    'Shipment',
    'ShipmentLine',
    'Account',
    'AccountMapping',
    'JournalEntry',
    'JournalLine',
    'TaxProfile',
    'TaxCategory',
    'TaxRule',
    'CustomerInvoice',
    'CustomerInvoiceLine',
    'SupplierInvoice',
    'Carrier',
    'Vehicle',
    'DriverProfile',
    'BillOfMaterials',
    'BomLine',
    'ProductionOrder',
    'Lead',
    'Opportunity',
    'CrmActivity',
    'ErpDocument',
    'PosSession',
    'PosOrder',
    'PosOrderLine',
    'PosPayment',
    'Employee',
    'AttendanceDevice',
    'EmployeeCredential',
    'AttendanceEvent',
    // HR (modules/hr)
    'EmployeeRate',
    'EmployeeAllowance',
    'EmployeeDependent',
    'HrSchedule',
    'HrLookup',
    'HrPayrollSettings',
    'HrContribution',
    'HrContributionBracket',
    'HrTaxBracket',
    'HrGovtSchedule',
    'HrLateRule',
    'HrHoliday',
    'HrCutoff',
    'LeaveRequest',
    'EapCase',
    'Loan',
    'LoanPayment',
    'PayAdjustment',
    'ServiceCharge',
    'PayrollRun',
    'PayrollItem',
    'JobPosting',
    'JobApplication',
]);
const SOFT_DELETE = new Set<string>([
    'Company',
    'Department',
    'UnitOfMeasure',
    'ProductCategory',
    'Product',
    'ProductVariant',
    'Supplier',
    'Customer',
    'Warehouse',
    'WarehouseZone',
    'WarehouseRack',
    'WarehouseShelf',
    'WarehouseBin',
    'WorkflowDefinition',
    'StockAdjustment',
    'StockTransfer',
    'CycleCount',
    'StockWaste',
    'PurchaseRequisition',
    'PurchaseOrder',
    'SalesQuotation',
    'SalesOrder',
    'Account',
    'TaxProfile',
    'CustomerInvoice',
    'SupplierInvoice',
    'Carrier',
    'Vehicle',
    'DriverProfile',
    'BillOfMaterials',
    'ProductionOrder',
    'Lead',
    'Opportunity',
    'ErpDocument',
    'Employee',
    'AttendanceDevice',
    'EmployeeCredential',
    'HrSchedule',
    'HrHoliday',
    'LeaveRequest',
    'EapCase',
    'Loan',
    'PayAdjustment',
    'PayrollRun',
    'JobPosting',
    'JobApplication',
]);
const COMPANY_SCOPED = new Set<string>([
    'Product',
    'ProductCategory',
    'ProductVariant',
    'ProductBundleItem',
    'Supplier',
    'Customer',
    'Warehouse',
    'Employee',
    'AttendanceDevice',
    'HrSchedule',
    'HrLookup',
    'HrPayrollSettings',
    'HrContribution',
    'HrContributionBracket',
    'HrTaxBracket',
    'HrGovtSchedule',
    'HrLateRule',
    'HrHoliday',
    'HrCutoff',
    'LeaveRequest',
    'EapCase',
    'Loan',
    'PayAdjustment',
    'ServiceCharge',
    'PayrollRun',
    'JobPosting',
]);
const READ_OPS = new Set(['findMany', 'findFirst', 'findFirstOrThrow', 'count', 'aggregate', 'groupBy']);
const WRITE_SINGLE = new Set(['create', 'upsert']);
function withFilters(where: any, model: string, tenantId: string | null, companyId: string | null) {
    const filters: any[] = [];
    if (where) filters.push(where);
    if (tenantId && TENANT_SCOPED.has(model)) filters.push({ tenant_id: tenantId });
    if (companyId && COMPANY_SCOPED.has(model)) filters.push({ company_id: companyId });
    if (SOFT_DELETE.has(model)) filters.push({ deleted_at: null });
    if (filters.length === 0) return undefined;
    if (filters.length === 1) return filters[0];
    return { AND: filters };
}
// Scopes every query by tenant and company (the lists above), soft-deleted rows hidden.
const scope = (client: typeof prisma) => client.$extends({
    name: 'erp-tenancy',
    query: {
        $allModels: {
            async $allOperations({ model, operation, args, query }: any) {
                const scoped = TENANT_SCOPED.has(model) || SOFT_DELETE.has(model) || COMPANY_SCOPED.has(model);
                if (!scoped) return query(args);
                const { tenantId, companyId } = getOrgContext();
                const companyScoped = COMPANY_SCOPED.has(model);
                args = args ?? {};
                if (READ_OPS.has(operation)) {
                    args.where = withFilters(args.where, model, tenantId, companyId);
                    return query(args);
                }
                if (WRITE_SINGLE.has(operation) && (tenantId || companyId)) {
                    const stamp = (data: any) => {
                        if (!data) return;
                        if (tenantId && TENANT_SCOPED.has(model) && data.tenant_id === undefined && !data.tenant) data.tenant_id = tenantId;
                        if (companyId && companyScoped && data.company_id === undefined && !data.company) data.company_id = companyId;
                    };
                    if (operation === 'create') stamp(args.data);
                    if (operation === 'upsert') stamp(args.create);
                    return query(args);
                }
                if (operation === 'createMany' && Array.isArray(args.data)) {
                    args.data = args.data.map((row: any) => ({
                        ...(tenantId && TENANT_SCOPED.has(model) && row.tenant_id === undefined ? { tenant_id: tenantId } : {}),
                        ...(companyId && companyScoped && row.company_id === undefined ? { company_id: companyId } : {}),
                        ...row,
                    }));
                    return query(args);
                }
                if ((operation === 'updateMany' || operation === 'deleteMany')) {
                    args.where = withFilters(args.where, model, tenantId, companyId);
                }
                if (SOFT_DELETE.has(model)) {
                    if (operation === 'delete') {
                        return (prisma as any)[lcFirst(model)].update({
                            where: args.where,
                            data: { deleted_at: new Date() },
                        });
                    }
                    if (operation === 'deleteMany') {
                        return (prisma as any)[lcFirst(model)].updateMany({
                            where: args.where,
                            data: { deleted_at: new Date() },
                        });
                    }
                }
                return query(args);
            },
        },
    },
});
const made = new WeakMap<object, ReturnType<typeof scope>>();
/** The client in use now (an app on its own database hands its own over at start), scoped; built once per client. */
export const erpDb = new Proxy({}, {
    get(_, key) {
        // lib/prisma.ts hands out the client in use under this key; a stand-in client (tests) is its own
        const client = (prisma as any)[Symbol.for('tracker.prisma.inUse')] ?? prisma;
        let scoped = made.get(client);
        if (!scoped) made.set(client, (scoped = scope(client)));
        const value = Reflect.get(scoped, key);
        return typeof value === 'function' ? value.bind(scoped) : value;
    },
}) as ReturnType<typeof scope>;
function lcFirst(s: string) {
    return s.charAt(0).toLowerCase() + s.slice(1);
}