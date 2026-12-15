-- Database per app, step 5: finance's tables live in its own database (tracker_finance). Its settings the shared code
-- reads on every sale (accounts, account mappings, fiscal periods, tax categories, profiles and rules) stay here as
-- copies, kept by admin (core/replica COPIES, owner finance).
-- DropForeignKey
ALTER TABLE `bank_settlement_lines` DROP FOREIGN KEY `bank_settlement_lines_settlement_id_fkey`;

-- DropForeignKey
ALTER TABLE `bank_transactions` DROP FOREIGN KEY `bank_transactions_bank_account_id_fkey`;

-- DropForeignKey
ALTER TABLE `budget_lines` DROP FOREIGN KEY `budget_lines_budget_id_fkey`;

-- DropForeignKey
ALTER TABLE `checks` DROP FOREIGN KEY `checks_bank_account_id_fkey`;

-- DropForeignKey
ALTER TABLE `customer_invoice_lines` DROP FOREIGN KEY `customer_invoice_lines_invoice_id_fkey`;

-- DropForeignKey
ALTER TABLE `depreciation_entries` DROP FOREIGN KEY `depreciation_entries_asset_id_fkey`;

-- DropForeignKey
ALTER TABLE `expense_lines` DROP FOREIGN KEY `expense_lines_claim_id_fkey`;

-- DropForeignKey
ALTER TABLE `journal_lines` DROP FOREIGN KEY `journal_lines_account_id_fkey`;

-- DropForeignKey
ALTER TABLE `journal_lines` DROP FOREIGN KEY `journal_lines_entry_id_fkey`;

-- DropForeignKey
ALTER TABLE `payment_allocations` DROP FOREIGN KEY `payment_allocations_payment_id_fkey`;

-- DropForeignKey
ALTER TABLE `revenue_recognition_entries` DROP FOREIGN KEY `revenue_recognition_entries_schedule_id_fkey`;

-- DropTable
DROP TABLE `bank_accounts`;

-- DropTable
DROP TABLE `bank_reconciliations`;

-- DropTable
DROP TABLE `bank_settlement_lines`;

-- DropTable
DROP TABLE `bank_settlements`;

-- DropTable
DROP TABLE `bank_transactions`;

-- DropTable
DROP TABLE `budget_lines`;

-- DropTable
DROP TABLE `budgets`;

-- DropTable
DROP TABLE `cash_transfers`;

-- DropTable
DROP TABLE `checks`;

-- DropTable
DROP TABLE `closing_checklist_items`;

-- DropTable
DROP TABLE `cost_centers`;

-- DropTable
DROP TABLE `credit_notes`;

-- DropTable
DROP TABLE `customer_invoice_lines`;

-- DropTable
DROP TABLE `customer_invoices`;

-- DropTable
DROP TABLE `debit_notes`;

-- DropTable
DROP TABLE `depreciation_entries`;

-- DropTable
DROP TABLE `exchange_rates`;

-- DropTable
DROP TABLE `expense_claims`;

-- DropTable
DROP TABLE `expense_lines`;

-- DropTable
DROP TABLE `fiscal_years`;

-- DropTable
DROP TABLE `fixed_assets`;

-- DropTable
DROP TABLE `journal_entries`;

-- DropTable
DROP TABLE `journal_lines`;

-- DropTable
DROP TABLE `ledger_payments`;

-- DropTable
DROP TABLE `payment_allocations`;

-- DropTable
DROP TABLE `payment_terms`;

-- DropTable
DROP TABLE `profit_centers`;

-- DropTable
DROP TABLE `recurring_billings`;

-- DropTable
DROP TABLE `revenue_recognition_entries`;

-- DropTable
DROP TABLE `revenue_schedules`;

-- DropTable
DROP TABLE `supplier_invoices`;

-- DropTable
DROP TABLE `tax_filings`;

