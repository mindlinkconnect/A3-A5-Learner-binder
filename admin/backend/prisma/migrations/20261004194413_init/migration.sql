/*
  Warnings:

  - You are about to drop the column `meeting_id` on the `therapy_ai_drafts` table. All the data in the column will be lost.
  - You are about to drop the `therapy_chat_reads` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `therapy_meetings` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `therapy_messages` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `therapy_team_goal_updates` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `therapy_team_goals` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE `therapy_ai_drafts` DROP FOREIGN KEY `therapy_ai_drafts_meeting_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_chat_reads` DROP FOREIGN KEY `therapy_chat_reads_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_meetings` DROP FOREIGN KEY `therapy_meetings_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_messages` DROP FOREIGN KEY `therapy_messages_parent_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_messages` DROP FOREIGN KEY `therapy_messages_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_team_goal_updates` DROP FOREIGN KEY `therapy_team_goal_updates_team_goal_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_team_goals` DROP FOREIGN KEY `therapy_team_goals_student_id_fkey`;

-- DropIndex
DROP INDEX `therapy_ai_drafts_meeting_id_kind_idx` ON `therapy_ai_drafts`;

-- AlterTable
ALTER TABLE `therapy_ai_drafts` DROP COLUMN `meeting_id`;

-- DropTable
DROP TABLE `therapy_chat_reads`;

-- DropTable
DROP TABLE `therapy_meetings`;

-- DropTable
DROP TABLE `therapy_messages`;

-- DropTable
DROP TABLE `therapy_team_goal_updates`;

-- DropTable
DROP TABLE `therapy_team_goals`;

-- CreateTable
CREATE TABLE `accounts` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `code` VARCHAR(20) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `type` VARCHAR(20) NOT NULL,
    `parent_id` VARCHAR(36) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `accounts_tenant_id_company_id_type_idx`(`tenant_id`, `company_id`, `type`),
    UNIQUE INDEX `accounts_tenant_id_company_id_code_key`(`tenant_id`, `company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `account_mappings` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `key` VARCHAR(40) NOT NULL,
    `scope_type` VARCHAR(20) NOT NULL DEFAULT 'company',
    `scope_id` VARCHAR(36) NOT NULL DEFAULT '',
    `account_id` VARCHAR(36) NOT NULL,

    UNIQUE INDEX `account_mappings_tenant_id_company_id_key_scope_type_scope_i_key`(`tenant_id`, `company_id`, `key`, `scope_type`, `scope_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `journal_entries` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `entry_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `memo` VARCHAR(255) NULL,
    `ref_type` VARCHAR(50) NULL,
    `ref_id` VARCHAR(36) NULL,
    `reverses_id` VARCHAR(36) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `journal_entries_tenant_id_company_id_entry_date_idx`(`tenant_id`, `company_id`, `entry_date`),
    INDEX `journal_entries_ref_type_ref_id_idx`(`ref_type`, `ref_id`),
    INDEX `journal_entries_reverses_id_idx`(`reverses_id`),
    UNIQUE INDEX `journal_entries_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fiscal_periods` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `code` VARCHAR(20) NOT NULL,
    `start_date` DATETIME(3) NOT NULL,
    `end_date` DATETIME(3) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'open',
    `closed_at` DATETIME(3) NULL,
    `closed_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `fiscal_periods_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    INDEX `fiscal_periods_tenant_id_company_id_start_date_end_date_idx`(`tenant_id`, `company_id`, `start_date`, `end_date`),
    UNIQUE INDEX `fiscal_periods_tenant_id_company_id_code_key`(`tenant_id`, `company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `journal_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `entry_id` VARCHAR(191) NOT NULL,
    `account_id` VARCHAR(191) NOT NULL,
    `debit` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `credit` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `memo` VARCHAR(255) NULL,

    INDEX `journal_lines_tenant_id_account_id_idx`(`tenant_id`, `account_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tax_profiles` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NULL,
    `country_code` VARCHAR(5) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `tax_profiles_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tax_categories` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `code` VARCHAR(30) NOT NULL,
    `name` VARCHAR(100) NOT NULL,

    UNIQUE INDEX `tax_categories_tenant_id_code_key`(`tenant_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tax_rules` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `profile_id` VARCHAR(191) NOT NULL,
    `category_id` VARCHAR(191) NOT NULL,
    `tax_type` VARCHAR(20) NOT NULL DEFAULT 'VAT',
    `rate` DECIMAL(7, 4) NOT NULL,
    `is_inclusive` BOOLEAN NOT NULL DEFAULT false,
    `valid_from` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `valid_to` DATETIME(3) NULL,
    `rounding` VARCHAR(20) NOT NULL DEFAULT 'HALF_UP',

    INDEX `tax_rules_tenant_id_profile_id_category_id_idx`(`tenant_id`, `profile_id`, `category_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customer_invoices` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `customer_id` VARCHAR(36) NOT NULL,
    `order_id` VARCHAR(36) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `invoice_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `due_date` DATETIME(3) NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
    `subtotal` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `tax_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `withholding_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `paid_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `fx_rate` DECIMAL(18, 8) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `customer_invoices_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `customer_invoices_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customer_invoice_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `invoice_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(36) NULL,
    `description` VARCHAR(255) NOT NULL,
    `qty` DECIMAL(18, 6) NOT NULL DEFAULT 1,
    `unit_price` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `tax_category_id` VARCHAR(36) NULL,
    `tax_rate` DECIMAL(7, 4) NOT NULL DEFAULT 0,
    `line_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,

    INDEX `customer_invoice_lines_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `supplier_invoices` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `supplier_id` VARCHAR(36) NOT NULL,
    `po_id` VARCHAR(36) NULL,
    `grn_id` VARCHAR(36) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `invoice_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `due_date` DATETIME(3) NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
    `subtotal` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `tax_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `withholding_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `paid_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `fx_rate` DECIMAL(18, 8) NOT NULL DEFAULT 1,
    `matched` BOOLEAN NOT NULL DEFAULT false,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `supplier_invoices_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `supplier_invoices_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ledger_payments` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `direction` VARCHAR(3) NOT NULL,
    `party_type` VARCHAR(20) NOT NULL,
    `party_id` VARCHAR(36) NOT NULL,
    `account_id` VARCHAR(36) NOT NULL,
    `payment_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
    `amount` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `unapplied` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `fx_rate` DECIMAL(18, 8) NOT NULL DEFAULT 1,
    `memo` VARCHAR(255) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'posted',
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `ledger_payments_tenant_id_company_id_party_type_party_id_idx`(`tenant_id`, `company_id`, `party_type`, `party_id`),
    INDEX `ledger_payments_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `ledger_payments_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_allocations` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `payment_id` VARCHAR(191) NOT NULL,
    `invoice_type` VARCHAR(20) NOT NULL,
    `invoice_id` VARCHAR(36) NOT NULL,
    `amount` DECIMAL(18, 4) NOT NULL DEFAULT 0,

    INDEX `payment_allocations_tenant_id_invoice_type_invoice_id_idx`(`tenant_id`, `invoice_type`, `invoice_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `exchange_rates` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `from_currency` VARCHAR(3) NOT NULL,
    `to_currency` VARCHAR(3) NOT NULL,
    `rate` DECIMAL(18, 8) NOT NULL,
    `as_of` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `exchange_rates_tenant_id_company_id_from_currency_to_currenc_idx`(`tenant_id`, `company_id`, `from_currency`, `to_currency`, `as_of`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `credit_notes` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `customer_id` VARCHAR(36) NOT NULL,
    `invoice_id` VARCHAR(36) NULL,
    `reason` VARCHAR(255) NULL,
    `amount` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `note_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `journal_entry_id` VARCHAR(36) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `credit_notes_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `credit_notes_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `debit_notes` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `supplier_id` VARCHAR(36) NOT NULL,
    `invoice_id` VARCHAR(36) NULL,
    `reason` VARCHAR(255) NULL,
    `amount` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `note_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `journal_entry_id` VARCHAR(36) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `debit_notes_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `debit_notes_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tax_filings` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `period_code` VARCHAR(20) NOT NULL,
    `tax_type` VARCHAR(20) NOT NULL DEFAULT 'VAT',
    `output_tax` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `input_tax` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `net_payable` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `reference` VARCHAR(80) NULL,
    `filed_at` DATETIME(3) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `tax_filings_tenant_id_company_id_period_code_idx`(`tenant_id`, `company_id`, `period_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `closing_checklist_items` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `period_code` VARCHAR(20) NOT NULL,
    `task` VARCHAR(200) NOT NULL,
    `is_done` BOOLEAN NOT NULL DEFAULT false,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `done_at` DATETIME(3) NULL,
    `done_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `closing_checklist_items_tenant_id_company_id_period_code_idx`(`tenant_id`, `company_id`, `period_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bank_accounts` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `name` VARCHAR(150) NOT NULL,
    `type` VARCHAR(10) NOT NULL DEFAULT 'bank',
    `bank_name` VARCHAR(150) NULL,
    `account_number` VARCHAR(60) NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
    `gl_account_id` VARCHAR(36) NULL,
    `opening_balance` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `bank_accounts_tenant_id_company_id_type_idx`(`tenant_id`, `company_id`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bank_transactions` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `bank_account_id` VARCHAR(191) NOT NULL,
    `txn_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `description` VARCHAR(255) NOT NULL,
    `type` VARCHAR(12) NOT NULL,
    `amount` DECIMAL(18, 4) NOT NULL,
    `reconciled` BOOLEAN NOT NULL DEFAULT false,
    `reconciliation_id` VARCHAR(36) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `bank_transactions_tenant_id_company_id_bank_account_id_txn_d_idx`(`tenant_id`, `company_id`, `bank_account_id`, `txn_date`),
    INDEX `bank_transactions_reconciliation_id_idx`(`reconciliation_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bank_reconciliations` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `bank_account_id` VARCHAR(36) NOT NULL,
    `statement_date` DATETIME(3) NOT NULL,
    `statement_balance` DECIMAL(18, 4) NOT NULL,
    `reconciled_balance` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completed_at` DATETIME(3) NULL,

    INDEX `bank_reconciliations_tenant_id_company_id_bank_account_id_idx`(`tenant_id`, `company_id`, `bank_account_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cash_transfers` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `from_account_id` VARCHAR(36) NOT NULL,
    `to_account_id` VARCHAR(36) NOT NULL,
    `amount` DECIMAL(18, 4) NOT NULL,
    `transfer_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `memo` VARCHAR(255) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'posted',
    `journal_entry_id` VARCHAR(36) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `cash_transfers_tenant_id_company_id_transfer_date_idx`(`tenant_id`, `company_id`, `transfer_date`),
    UNIQUE INDEX `cash_transfers_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `checks` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `bank_account_id` VARCHAR(191) NOT NULL,
    `check_number` VARCHAR(40) NOT NULL,
    `payee` VARCHAR(150) NOT NULL,
    `amount` DECIMAL(18, 4) NOT NULL,
    `check_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `memo` VARCHAR(255) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'issued',
    `cleared_at` DATETIME(3) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `checks_tenant_id_company_id_bank_account_id_status_idx`(`tenant_id`, `company_id`, `bank_account_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `budgets` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `name` VARCHAR(150) NOT NULL,
    `fiscal_year` VARCHAR(20) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `created_by` VARCHAR(36) NULL,
    `approved_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `budgets_tenant_id_company_id_fiscal_year_idx`(`tenant_id`, `company_id`, `fiscal_year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `budget_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `budget_id` VARCHAR(191) NOT NULL,
    `account_id` VARCHAR(36) NOT NULL,
    `period_code` VARCHAR(20) NOT NULL DEFAULT '',
    `amount` DECIMAL(18, 4) NOT NULL DEFAULT 0,

    INDEX `budget_lines_tenant_id_budget_id_idx`(`tenant_id`, `budget_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ecom_storefronts` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `name` VARCHAR(150) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
    `is_live` BOOLEAN NOT NULL DEFAULT false,
    `announcement` VARCHAR(300) NULL,
    `support_email` VARCHAR(200) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `ecom_storefronts_slug_idx`(`slug`),
    UNIQUE INDEX `ecom_storefronts_tenant_id_company_id_key`(`tenant_id`, `company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ecom_listings` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `product_id` VARCHAR(36) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT NULL,
    `price` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `compare_at_price` DECIMAL(18, 2) NULL,
    `image_url` VARCHAR(500) NULL,
    `is_published` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `ecom_listings_tenant_id_company_id_is_published_idx`(`tenant_id`, `company_id`, `is_published`),
    UNIQUE INDEX `ecom_listings_tenant_id_company_id_product_id_key`(`tenant_id`, `company_id`, `product_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ecom_orders` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `customer_name` VARCHAR(200) NOT NULL,
    `email` VARCHAR(200) NULL,
    `phone` VARCHAR(50) NULL,
    `ship_to` VARCHAR(500) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    `currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
    `subtotal` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `shipping_fee` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `total` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `sales_order_id` VARCHAR(36) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `ecom_orders_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `ecom_orders_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ecom_order_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `order_id` VARCHAR(36) NOT NULL,
    `listing_id` VARCHAR(36) NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `qty` DECIMAL(12, 2) NOT NULL DEFAULT 1,
    `unit_price` DECIMAL(18, 2) NOT NULL DEFAULT 0,

    INDEX `ecom_order_lines_order_id_idx`(`order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `expense_claims` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `kind` VARCHAR(12) NOT NULL DEFAULT 'claim',
    `claimant` VARCHAR(150) NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
    `total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `journal_entry_id` VARCHAR(36) NULL,
    `submitted_at` DATETIME(3) NULL,
    `approved_by` VARCHAR(36) NULL,
    `reimbursed_at` DATETIME(3) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `expense_claims_tenant_id_company_id_kind_status_idx`(`tenant_id`, `company_id`, `kind`, `status`),
    UNIQUE INDEX `expense_claims_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `expense_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `claim_id` VARCHAR(191) NOT NULL,
    `expense_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `category` VARCHAR(80) NULL,
    `description` VARCHAR(255) NOT NULL,
    `amount` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `account_id` VARCHAR(36) NULL,

    INDEX `expense_lines_tenant_id_claim_id_idx`(`tenant_id`, `claim_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_terms` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `code` VARCHAR(20) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `days_due` INTEGER NOT NULL DEFAULT 0,
    `discount_percent` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `discount_days` INTEGER NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `payment_terms_tenant_id_company_id_idx`(`tenant_id`, `company_id`),
    UNIQUE INDEX `payment_terms_tenant_id_company_id_code_key`(`tenant_id`, `company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cost_centers` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `code` VARCHAR(20) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `parent_id` VARCHAR(36) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `cost_centers_tenant_id_company_id_idx`(`tenant_id`, `company_id`),
    UNIQUE INDEX `cost_centers_tenant_id_company_id_code_key`(`tenant_id`, `company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `profit_centers` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `code` VARCHAR(20) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `parent_id` VARCHAR(36) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `profit_centers_tenant_id_company_id_idx`(`tenant_id`, `company_id`),
    UNIQUE INDEX `profit_centers_tenant_id_company_id_code_key`(`tenant_id`, `company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fiscal_years` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `code` VARCHAR(20) NOT NULL,
    `start_date` DATETIME(3) NOT NULL,
    `end_date` DATETIME(3) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'open',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `fiscal_years_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `fiscal_years_tenant_id_company_id_code_key`(`tenant_id`, `company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fixed_assets` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `code` VARCHAR(30) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `category` VARCHAR(80) NULL,
    `acquisition_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `cost` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `salvage_value` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `useful_life_months` INTEGER NOT NULL DEFAULT 12,
    `depreciation_method` VARCHAR(20) NOT NULL DEFAULT 'straight_line',
    `accumulated_depreciation` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `gl_asset_account_id` VARCHAR(36) NULL,
    `gl_expense_account_id` VARCHAR(36) NULL,
    `gl_accum_account_id` VARCHAR(36) NULL,
    `disposal_date` DATETIME(3) NULL,
    `disposal_proceeds` DECIMAL(18, 4) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `fixed_assets_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `fixed_assets_tenant_id_company_id_code_key`(`tenant_id`, `company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `depreciation_entries` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `asset_id` VARCHAR(191) NOT NULL,
    `period_code` VARCHAR(20) NOT NULL,
    `amount` DECIMAL(18, 4) NOT NULL,
    `run_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `journal_entry_id` VARCHAR(36) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `depreciation_entries_tenant_id_company_id_period_code_idx`(`tenant_id`, `company_id`, `period_code`),
    UNIQUE INDEX `depreciation_entries_tenant_id_asset_id_period_code_key`(`tenant_id`, `asset_id`, `period_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_employees` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `employee_no` VARCHAR(50) NOT NULL,
    `user_id` VARCHAR(36) NULL,
    `first_name` VARCHAR(100) NOT NULL,
    `last_name` VARCHAR(100) NOT NULL,
    `department_id` VARCHAR(36) NULL,
    `position` VARCHAR(100) NULL,
    `employment_type` VARCHAR(40) NULL,
    `email` VARCHAR(200) NULL,
    `phone` VARCHAR(50) NULL,
    `hired_at` DATETIME(3) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `hr_employees_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `hr_employees_tenant_id_company_id_employee_no_key`(`tenant_id`, `company_id`, `employee_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_attendance_devices` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `device_code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `branch_id` VARCHAR(36) NULL,
    `location` VARCHAR(150) NULL,
    `model` VARCHAR(100) NULL,
    `cap_nfc` BOOLEAN NOT NULL DEFAULT false,
    `cap_fingerprint` BOOLEAN NOT NULL DEFAULT false,
    `cap_face` BOOLEAN NOT NULL DEFAULT false,
    `api_key_hash` VARCHAR(64) NOT NULL,
    `api_key_prefix` VARCHAR(20) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `last_seen_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `hr_attendance_devices_api_key_hash_idx`(`api_key_hash`),
    UNIQUE INDEX `hr_attendance_devices_tenant_id_company_id_device_code_key`(`tenant_id`, `company_id`, `device_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_employee_credentials` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `employee_id` VARCHAR(36) NOT NULL,
    `method` VARCHAR(20) NOT NULL,
    `nfc_uid_hash` VARCHAR(64) NULL,
    `nfc_uid_last4` VARCHAR(8) NULL,
    `external_ref` VARCHAR(200) NULL,
    `enrolled_device_id` VARCHAR(36) NULL,
    `finger_position` VARCHAR(40) NULL,
    `label` VARCHAR(100) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `enrolled_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `hr_employee_credentials_employee_id_idx`(`employee_id`),
    INDEX `hr_employee_credentials_tenant_id_method_idx`(`tenant_id`, `method`),
    UNIQUE INDEX `hr_employee_credentials_tenant_id_nfc_uid_hash_key`(`tenant_id`, `nfc_uid_hash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_attendance_events` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `employee_id` VARCHAR(36) NOT NULL,
    `device_id` VARCHAR(36) NULL,
    `method` VARCHAR(20) NOT NULL,
    `direction` VARCHAR(10) NOT NULL,
    `source` VARCHAR(20) NOT NULL DEFAULT 'device',
    `captured_at` DATETIME(3) NOT NULL,
    `received_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `match_score` DECIMAL(5, 4) NULL,
    `photo_url` VARCHAR(300) NULL,
    `nfc_uid_hash` VARCHAR(64) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'accepted',
    `reject_reason` VARCHAR(150) NULL,
    `note` VARCHAR(300) NULL,
    `idempotency_key` VARCHAR(100) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `hr_attendance_events_tenant_id_company_id_employee_id_captur_idx`(`tenant_id`, `company_id`, `employee_id`, `captured_at`),
    INDEX `hr_attendance_events_tenant_id_device_id_idx`(`tenant_id`, `device_id`),
    UNIQUE INDEX `hr_attendance_events_tenant_id_idempotency_key_key`(`tenant_id`, `idempotency_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_leave_requests` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `employee_id` VARCHAR(36) NOT NULL,
    `type` VARCHAR(30) NOT NULL,
    `start_date` DATETIME(3) NOT NULL,
    `end_date` DATETIME(3) NOT NULL,
    `days` DECIMAL(6, 2) NOT NULL DEFAULT 0,
    `reason` TEXT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    `decided_by` VARCHAR(36) NULL,
    `decided_at` DATETIME(3) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `hr_leave_requests_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    INDEX `hr_leave_requests_tenant_id_employee_id_idx`(`tenant_id`, `employee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_payroll_runs` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `period_code` VARCHAR(10) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `notes` TEXT NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `hr_payroll_runs_tenant_id_company_id_period_code_idx`(`tenant_id`, `company_id`, `period_code`),
    UNIQUE INDEX `hr_payroll_runs_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_payroll_items` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `run_id` VARCHAR(36) NOT NULL,
    `employee_id` VARCHAR(36) NOT NULL,
    `gross` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `allowances` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `deductions` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `tax` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `net` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `notes` VARCHAR(255) NULL,

    INDEX `hr_payroll_items_tenant_id_employee_id_idx`(`tenant_id`, `employee_id`),
    UNIQUE INDEX `hr_payroll_items_run_id_employee_id_key`(`run_id`, `employee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_job_postings` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `title` VARCHAR(200) NOT NULL,
    `department_id` VARCHAR(36) NULL,
    `location` VARCHAR(150) NULL,
    `employment_type` VARCHAR(40) NULL,
    `description` TEXT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'open',
    `openings` INTEGER NOT NULL DEFAULT 1,
    `linkedin_post_urn` VARCHAR(100) NULL,
    `linkedin_post_url` VARCHAR(300) NULL,
    `posted_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `hr_job_postings_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_job_applications` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `posting_id` VARCHAR(36) NOT NULL,
    `candidate_name` VARCHAR(200) NOT NULL,
    `email` VARCHAR(200) NULL,
    `phone` VARCHAR(50) NULL,
    `resume_url` VARCHAR(500) NULL,
    `stage` VARCHAR(20) NOT NULL DEFAULT 'applied',
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `hr_job_applications_tenant_id_posting_id_stage_idx`(`tenant_id`, `posting_id`, `stage`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inventory_lots` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `product_id` VARCHAR(36) NOT NULL,
    `lot_number` VARCHAR(64) NOT NULL,
    `expiry_date` DATETIME(3) NULL,
    `expiry_alerted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `inventory_lots_tenant_id_company_id_expiry_date_idx`(`tenant_id`, `company_id`, `expiry_date`),
    UNIQUE INDEX `inventory_lots_tenant_id_product_id_lot_number_key`(`tenant_id`, `product_id`, `lot_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inventory_ledger` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `warehouse_id` VARCHAR(36) NOT NULL,
    `bin_id` VARCHAR(36) NOT NULL DEFAULT '',
    `product_id` VARCHAR(36) NOT NULL,
    `variant_id` VARCHAR(36) NOT NULL DEFAULT '',
    `lot_id` VARCHAR(36) NOT NULL DEFAULT '',
    `qty` DECIMAL(18, 6) NOT NULL,
    `movement_type` VARCHAR(20) NOT NULL,
    `state` VARCHAR(20) NOT NULL DEFAULT 'available',
    `unit_cost` DECIMAL(18, 6) NOT NULL DEFAULT 0,
    `ref_type` VARCHAR(50) NULL,
    `ref_id` VARCHAR(36) NULL,
    `notes` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_by` VARCHAR(36) NULL,

    INDEX `inventory_ledger_tenant_id_company_id_product_id_warehouse_i_idx`(`tenant_id`, `company_id`, `product_id`, `warehouse_id`),
    INDEX `inventory_ledger_tenant_id_company_id_created_at_idx`(`tenant_id`, `company_id`, `created_at`),
    INDEX `inventory_ledger_ref_type_ref_id_idx`(`ref_type`, `ref_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_levels` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `warehouse_id` VARCHAR(36) NOT NULL,
    `bin_id` VARCHAR(36) NOT NULL DEFAULT '',
    `product_id` VARCHAR(36) NOT NULL,
    `variant_id` VARCHAR(36) NOT NULL DEFAULT '',
    `lot_id` VARCHAR(36) NOT NULL DEFAULT '',
    `state` VARCHAR(20) NOT NULL DEFAULT 'available',
    `qty` DECIMAL(18, 6) NOT NULL DEFAULT 0,
    `avg_cost` DECIMAL(18, 6) NOT NULL DEFAULT 0,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `stock_levels_tenant_id_company_id_product_id_idx`(`tenant_id`, `company_id`, `product_id`),
    UNIQUE INDEX `stock_levels_tenant_id_warehouse_id_bin_id_product_id_varian_key`(`tenant_id`, `warehouse_id`, `bin_id`, `product_id`, `variant_id`, `lot_id`, `state`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_adjustments` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `reason` VARCHAR(255) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `notes` TEXT NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `posted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `stock_adjustments_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `stock_adjustments_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_adjustment_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `adjustment_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `lot_id` VARCHAR(36) NOT NULL DEFAULT '',
    `bin_id` VARCHAR(36) NOT NULL DEFAULT '',
    `qty_change` DECIMAL(18, 6) NOT NULL,
    `unit_cost` DECIMAL(18, 6) NOT NULL DEFAULT 0,
    `reason` VARCHAR(255) NULL,

    INDEX `stock_adjustment_lines_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_transfers` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `from_warehouse_id` VARCHAR(36) NOT NULL,
    `to_warehouse_id` VARCHAR(36) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `notes` TEXT NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `posted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `stock_transfers_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_transfer_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `transfer_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `lot_id` VARCHAR(36) NOT NULL DEFAULT '',
    `qty` DECIMAL(18, 6) NOT NULL,

    INDEX `stock_transfer_lines_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inventory_cost_layers` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `product_id` VARCHAR(36) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `unit_cost` DECIMAL(18, 6) NOT NULL,
    `qty_received` DECIMAL(18, 6) NOT NULL,
    `qty_remaining` DECIMAL(18, 6) NOT NULL,
    `ref_type` VARCHAR(50) NULL,
    `ref_id` VARCHAR(36) NULL,
    `received_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `inventory_cost_layers_tenant_id_product_id_warehouse_id_qty__idx`(`tenant_id`, `product_id`, `warehouse_id`, `qty_remaining`, `received_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inventory_serials` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `product_id` VARCHAR(36) NOT NULL,
    `serial_number` VARCHAR(120) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'in_stock',
    `warehouse_id` VARCHAR(36) NULL,
    `lot_id` VARCHAR(36) NULL,
    `unit_cost` DECIMAL(18, 6) NOT NULL DEFAULT 0,
    `ref_type` VARCHAR(50) NULL,
    `ref_id` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `inventory_serials_tenant_id_status_idx`(`tenant_id`, `status`),
    UNIQUE INDEX `inventory_serials_tenant_id_product_id_serial_number_key`(`tenant_id`, `product_id`, `serial_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cycle_counts` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'open',
    `blind` BOOLEAN NOT NULL DEFAULT true,
    `notes` TEXT NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `adjustment_id` VARCHAR(36) NULL,
    `posted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `cycle_counts_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `cycle_counts_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_wastes` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `reason` VARCHAR(30) NOT NULL DEFAULT 'spoilage',
    `notes` TEXT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'posted',
    `created_by` VARCHAR(36) NOT NULL,
    `posted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `stock_wastes_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `stock_wastes_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_waste_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `waste_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `lot_id` VARCHAR(36) NOT NULL DEFAULT '',
    `qty` DECIMAL(18, 6) NOT NULL,
    `unit_cost` DECIMAL(18, 6) NOT NULL DEFAULT 0,
    `reason` VARCHAR(255) NULL,

    INDEX `stock_waste_lines_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cycle_count_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `count_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `lot_id` VARCHAR(36) NOT NULL DEFAULT '',
    `bin_id` VARCHAR(36) NOT NULL DEFAULT '',
    `system_qty` DECIMAL(18, 6) NOT NULL,
    `counted_qty` DECIMAL(18, 6) NULL,
    `unit_cost` DECIMAL(18, 6) NOT NULL DEFAULT 0,

    INDEX `cycle_count_lines_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `qc_inspections` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `product_id` VARCHAR(36) NOT NULL,
    `lot_id` VARCHAR(36) NOT NULL DEFAULT '',
    `warehouse_id` VARCHAR(36) NOT NULL,
    `grn_id` VARCHAR(36) NULL,
    `qty` DECIMAL(18, 6) NOT NULL,
    `result` VARCHAR(10) NOT NULL,
    `notes` VARCHAR(500) NULL,
    `inspected_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `qc_inspections_tenant_id_company_id_created_at_idx`(`tenant_id`, `company_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `units_of_measure` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `code` VARCHAR(20) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `precision` INTEGER NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `units_of_measure_tenant_id_code_key`(`tenant_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `product_categories` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `parent_id` VARCHAR(191) NULL,
    `name` VARCHAR(150) NOT NULL,
    `code` VARCHAR(50) NULL,
    `tax_category_id` VARCHAR(36) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `product_categories_tenant_id_company_id_idx`(`tenant_id`, `company_id`),
    UNIQUE INDEX `product_categories_tenant_id_company_id_code_key`(`tenant_id`, `company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `sku` VARCHAR(64) NOT NULL,
    `barcode` VARCHAR(64) NULL,
    `qr_code` VARCHAR(255) NULL,
    `name` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `brand` VARCHAR(100) NULL,
    `image_url` VARCHAR(500) NULL,
    `category_id` VARCHAR(191) NULL,
    `uom_id` VARCHAR(191) NOT NULL,
    `product_type` VARCHAR(20) NOT NULL DEFAULT 'standard',
    `cost_price` DECIMAL(18, 6) NOT NULL DEFAULT 0,
    `selling_price` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `costing_method` VARCHAR(10) NOT NULL DEFAULT 'WAVG',
    `standard_cost` DECIMAL(18, 6) NOT NULL DEFAULT 0,
    `tax_category_id` VARCHAR(36) NULL,
    `reorder_point` DECIMAL(18, 6) NOT NULL DEFAULT 0,
    `safety_stock` DECIMAL(18, 6) NOT NULL DEFAULT 0,
    `min_stock` DECIMAL(18, 6) NULL,
    `max_stock` DECIMAL(18, 6) NULL,
    `track_batch` BOOLEAN NOT NULL DEFAULT false,
    `track_serial` BOOLEAN NOT NULL DEFAULT false,
    `track_expiry` BOOLEAN NOT NULL DEFAULT false,
    `track_lot` BOOLEAN NOT NULL DEFAULT false,
    `controlled_schedule` VARCHAR(10) NULL,
    `qc_required` BOOLEAN NOT NULL DEFAULT false,
    `is_recipe` BOOLEAN NOT NULL DEFAULT false,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `products_tenant_id_company_id_name_idx`(`tenant_id`, `company_id`, `name`),
    INDEX `products_tenant_id_company_id_category_id_idx`(`tenant_id`, `company_id`, `category_id`),
    INDEX `products_tenant_id_company_id_barcode_idx`(`tenant_id`, `company_id`, `barcode`),
    UNIQUE INDEX `products_tenant_id_company_id_sku_key`(`tenant_id`, `company_id`, `sku`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `product_variants` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `product_id` VARCHAR(191) NOT NULL,
    `sku` VARCHAR(64) NOT NULL,
    `barcode` VARCHAR(64) NULL,
    `name` VARCHAR(150) NOT NULL,
    `attributes` JSON NULL,
    `cost_price` DECIMAL(18, 6) NULL,
    `selling_price` DECIMAL(18, 4) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `product_variants_product_id_idx`(`product_id`),
    UNIQUE INDEX `product_variants_tenant_id_company_id_sku_key`(`tenant_id`, `company_id`, `sku`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `product_bundle_items` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `parent_product_id` VARCHAR(191) NOT NULL,
    `component_product_id` VARCHAR(191) NOT NULL,
    `quantity` DECIMAL(18, 6) NOT NULL DEFAULT 1,

    INDEX `product_bundle_items_tenant_id_idx`(`tenant_id`),
    UNIQUE INDEX `product_bundle_items_parent_product_id_component_product_id_key`(`parent_product_id`, `component_product_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `suppliers` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `code` VARCHAR(50) NULL,
    `name` VARCHAR(200) NOT NULL,
    `email` VARCHAR(200) NULL,
    `phone` VARCHAR(50) NULL,
    `website` VARCHAR(255) NULL,
    `address` VARCHAR(255) NULL,
    `city` VARCHAR(100) NULL,
    `country` VARCHAR(100) NULL,
    `tax_id` VARCHAR(50) NULL,
    `payment_terms` VARCHAR(50) NULL,
    `lead_time_days` INTEGER NOT NULL DEFAULT 0,
    `rating` DECIMAL(3, 2) NULL,
    `license_no` VARCHAR(80) NULL,
    `license_expiry` DATETIME(3) NULL,
    `license_alerted_at` DATETIME(3) NULL,
    `tax_exempt` BOOLEAN NOT NULL DEFAULT false,
    `tax_exemption_no` VARCHAR(60) NULL,
    `withholding_tax_category_id` VARCHAR(36) NULL,
    `contacts` JSON NULL,
    `certifications` JSON NULL,
    `notes` TEXT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `suppliers_tenant_id_company_id_name_idx`(`tenant_id`, `company_id`, `name`),
    UNIQUE INDEX `suppliers_tenant_id_company_id_code_key`(`tenant_id`, `company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customers` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `code` VARCHAR(50) NULL,
    `name` VARCHAR(200) NOT NULL,
    `email` VARCHAR(200) NULL,
    `phone` VARCHAR(50) NULL,
    `billing_address` VARCHAR(255) NULL,
    `shipping_address` VARCHAR(255) NULL,
    `city` VARCHAR(100) NULL,
    `country` VARCHAR(100) NULL,
    `tax_id` VARCHAR(50) NULL,
    `credit_limit` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `payment_terms` VARCHAR(50) NULL,
    `tax_exempt` BOOLEAN NOT NULL DEFAULT false,
    `tax_exemption_no` VARCHAR(60) NULL,
    `withholding_tax_category_id` VARCHAR(36) NULL,
    `notes` TEXT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `customers_tenant_id_company_id_name_idx`(`tenant_id`, `company_id`, `name`),
    UNIQUE INDEX `customers_tenant_id_company_id_code_key`(`tenant_id`, `company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `warehouses` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(191) NULL,
    `branch_id` VARCHAR(36) NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `address` VARCHAR(255) NULL,
    `type` VARCHAR(30) NOT NULL DEFAULT 'general',
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `warehouses_tenant_id_idx`(`tenant_id`),
    UNIQUE INDEX `warehouses_tenant_id_code_key`(`tenant_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `warehouse_zones` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `warehouse_id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(150) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `warehouse_zones_tenant_id_idx`(`tenant_id`),
    UNIQUE INDEX `warehouse_zones_warehouse_id_code_key`(`warehouse_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `warehouse_racks` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `zone_id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(150) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `warehouse_racks_tenant_id_idx`(`tenant_id`),
    UNIQUE INDEX `warehouse_racks_zone_id_code_key`(`zone_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `warehouse_shelves` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `rack_id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(150) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `warehouse_shelves_tenant_id_idx`(`tenant_id`),
    UNIQUE INDEX `warehouse_shelves_rack_id_code_key`(`rack_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `warehouse_bins` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `shelf_id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `barcode` VARCHAR(64) NULL,
    `bin_type` VARCHAR(30) NOT NULL DEFAULT 'picking',
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `warehouse_bins_tenant_id_idx`(`tenant_id`),
    UNIQUE INDEX `warehouse_bins_shelf_id_code_key`(`shelf_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `number_sequences` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `doc_type` VARCHAR(50) NOT NULL,
    `prefix` VARCHAR(20) NOT NULL DEFAULT '',
    `padding` INTEGER NOT NULL DEFAULT 5,
    `next_value` INTEGER NOT NULL DEFAULT 1,
    `period` VARCHAR(10) NOT NULL DEFAULT '',
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `number_sequences_tenant_id_company_id_doc_type_period_key`(`tenant_id`, `company_id`, `doc_type`, `period`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `carriers` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `phone` VARCHAR(50) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `carriers_tenant_id_company_id_code_key`(`tenant_id`, `company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vehicles` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `plate_no` VARCHAR(30) NOT NULL,
    `type` VARCHAR(30) NOT NULL DEFAULT 'van',
    `capacity` VARCHAR(100) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `vehicles_tenant_id_company_id_plate_no_key`(`tenant_id`, `company_id`, `plate_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `driver_profiles` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `user_id` VARCHAR(36) NULL,
    `name` VARCHAR(150) NOT NULL,
    `license_no` VARCHAR(50) NULL,
    `phone` VARCHAR(50) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `driver_profiles_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bills_of_materials` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `product_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `output_qty` DECIMAL(18, 6) NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `bills_of_materials_tenant_id_company_id_product_id_version_key`(`tenant_id`, `company_id`, `product_id`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bom_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `bom_id` VARCHAR(191) NOT NULL,
    `component_product_id` VARCHAR(36) NOT NULL,
    `qty` DECIMAL(18, 6) NOT NULL,
    `scrap_pct` DECIMAL(5, 2) NOT NULL DEFAULT 0,

    INDEX `bom_lines_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `production_orders` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `bom_id` VARCHAR(191) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `qty_planned` DECIMAL(18, 6) NOT NULL,
    `qty_produced` DECIMAL(18, 6) NOT NULL DEFAULT 0,
    `labor_cost` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `overhead_cost` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `started_at` DATETIME(3) NULL,
    `completed_at` DATETIME(3) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `production_orders_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `production_orders_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `crm_leads` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `name` VARCHAR(150) NOT NULL,
    `company` VARCHAR(150) NULL,
    `email` VARCHAR(200) NULL,
    `phone` VARCHAR(50) NULL,
    `source` VARCHAR(50) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'new',
    `owner_id` VARCHAR(36) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `crm_leads_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `crm_opportunities` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `lead_id` VARCHAR(36) NULL,
    `customer_id` VARCHAR(36) NULL,
    `name` VARCHAR(200) NOT NULL,
    `stage` VARCHAR(20) NOT NULL DEFAULT 'prospecting',
    `amount` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `expected_close` DATETIME(3) NULL,
    `owner_id` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `crm_opportunities_tenant_id_company_id_stage_idx`(`tenant_id`, `company_id`, `stage`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `crm_activities` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `entity_type` VARCHAR(20) NOT NULL,
    `entity_id` VARCHAR(36) NOT NULL,
    `type` VARCHAR(20) NOT NULL,
    `subject` VARCHAR(255) NOT NULL,
    `due_at` DATETIME(3) NULL,
    `done` BOOLEAN NOT NULL DEFAULT false,
    `notes` TEXT NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `crm_activities_tenant_id_entity_type_entity_id_idx`(`tenant_id`, `entity_type`, `entity_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `erp_documents` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `entity_type` VARCHAR(50) NULL,
    `entity_id` VARCHAR(36) NULL,
    `name` VARCHAR(255) NOT NULL,
    `file_path` VARCHAR(500) NOT NULL,
    `mime_type` VARCHAR(100) NULL,
    `size` INTEGER NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `parent_id` VARCHAR(36) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `uploaded_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `erp_documents_tenant_id_company_id_entity_type_entity_id_idx`(`tenant_id`, `company_id`, `entity_type`, `entity_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `work_centers` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `cost_per_hour` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `work_centers_tenant_id_company_id_code_key`(`tenant_id`, `company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `routing_operations` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `bom_id` VARCHAR(191) NOT NULL,
    `work_center_id` VARCHAR(36) NOT NULL,
    `sequence` INTEGER NOT NULL DEFAULT 1,
    `name` VARCHAR(150) NOT NULL,
    `run_minutes_per_unit` DECIMAL(12, 4) NOT NULL DEFAULT 0,
    `setup_minutes` DECIMAL(12, 4) NOT NULL DEFAULT 0,

    INDEX `routing_operations_tenant_id_bom_id_idx`(`tenant_id`, `bom_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `delivery_runs` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `driver_id` VARCHAR(36) NULL,
    `vehicle_id` VARCHAR(36) NULL,
    `run_date` DATETIME(3) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'planned',
    `notes` TEXT NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,

    INDEX `delivery_runs_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `delivery_runs_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_sessions` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `terminal` VARCHAR(50) NOT NULL DEFAULT 'MAIN',
    `status` VARCHAR(20) NOT NULL DEFAULT 'open',
    `opening_float` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `cash_sales` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `other_sales` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `refunds_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `tx_count` INTEGER NOT NULL DEFAULT 0,
    `expected_cash` DECIMAL(18, 4) NULL,
    `counted_cash` DECIMAL(18, 4) NULL,
    `variance` DECIMAL(18, 4) NULL,
    `opened_by` VARCHAR(36) NOT NULL,
    `opened_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `closed_by` VARCHAR(36) NULL,
    `closed_at` DATETIME(3) NULL,
    `notes` TEXT NULL,

    INDEX `pos_sessions_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `pos_sessions_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_orders` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `session_id` VARCHAR(191) NOT NULL,
    `number` VARCHAR(40) NOT NULL,
    `customer_id` VARCHAR(36) NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'paid',
    `subtotal` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `discount_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `tax_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `paid_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `change_due` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pos_orders_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    INDEX `pos_orders_session_id_idx`(`session_id`),
    UNIQUE INDEX `pos_orders_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_order_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `order_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `qty` DECIMAL(18, 6) NOT NULL,
    `unit_price` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `discount` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `tax_category_id` VARCHAR(36) NULL,
    `tax_rate` DECIMAL(7, 4) NOT NULL DEFAULT 0,
    `line_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,

    INDEX `pos_order_lines_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_payments` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `order_id` VARCHAR(191) NOT NULL,
    `method` VARCHAR(20) NOT NULL,
    `provider` VARCHAR(50) NULL,
    `amount` DECIMAL(18, 4) NOT NULL,
    `reference` VARCHAR(150) NULL,

    INDEX `pos_payments_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_requisitions` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `requested_by` VARCHAR(36) NOT NULL,
    `needed_by` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `purchase_requisitions_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `purchase_requisitions_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_requisition_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `requisition_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `qty` DECIMAL(18, 6) NOT NULL,
    `est_unit_price` DECIMAL(18, 4) NOT NULL DEFAULT 0,

    INDEX `purchase_requisition_lines_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_orders` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `supplier_id` VARCHAR(36) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `requisition_id` VARCHAR(36) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `order_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expected_date` DATETIME(3) NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
    `subtotal` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `tax_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `notes` TEXT NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `purchase_orders_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    INDEX `purchase_orders_tenant_id_company_id_supplier_id_idx`(`tenant_id`, `company_id`, `supplier_id`),
    UNIQUE INDEX `purchase_orders_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_order_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `po_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `qty` DECIMAL(18, 6) NOT NULL,
    `unit_price` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `tax_category_id` VARCHAR(36) NULL,
    `received_qty` DECIMAL(18, 6) NOT NULL DEFAULT 0,

    INDEX `purchase_order_lines_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `goods_receipts` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `po_id` VARCHAR(191) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'posted',
    `received_by` VARCHAR(36) NOT NULL,
    `received_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `notes` TEXT NULL,

    INDEX `goods_receipts_tenant_id_company_id_po_id_idx`(`tenant_id`, `company_id`, `po_id`),
    UNIQUE INDEX `goods_receipts_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `goods_receipt_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `grn_id` VARCHAR(191) NOT NULL,
    `po_line_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `qty` DECIMAL(18, 6) NOT NULL,
    `unit_cost` DECIMAL(18, 6) NOT NULL DEFAULT 0,
    `lot_number` VARCHAR(64) NULL,
    `expiry_date` DATETIME(3) NULL,
    `bin_id` VARCHAR(36) NOT NULL DEFAULT '',

    INDEX `goods_receipt_lines_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `supplier_prices` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `supplier_id` VARCHAR(36) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `unit_price` DECIMAL(18, 6) NOT NULL DEFAULT 0,
    `currency` VARCHAR(3) NULL,
    `min_qty` DECIMAL(18, 6) NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `supplier_prices_tenant_id_company_id_product_id_idx`(`tenant_id`, `company_id`, `product_id`),
    UNIQUE INDEX `supplier_prices_tenant_id_company_id_supplier_id_product_id_key`(`tenant_id`, `company_id`, `supplier_id`, `product_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `revenue_schedules` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `description` VARCHAR(200) NOT NULL,
    `method` VARCHAR(20) NOT NULL DEFAULT 'ratable',
    `total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `recognized` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `start_date` DATETIME(3) NOT NULL,
    `end_date` DATETIME(3) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `gl_deferred_account_id` VARCHAR(36) NULL,
    `gl_revenue_account_id` VARCHAR(36) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `revenue_schedules_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `revenue_schedules_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `revenue_recognition_entries` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `schedule_id` VARCHAR(191) NOT NULL,
    `period_code` VARCHAR(20) NOT NULL,
    `amount` DECIMAL(18, 4) NOT NULL,
    `run_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `journal_entry_id` VARCHAR(36) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `revenue_recognition_entries_tenant_id_company_id_period_code_idx`(`tenant_id`, `company_id`, `period_code`),
    UNIQUE INDEX `revenue_recognition_entries_tenant_id_schedule_id_period_cod_key`(`tenant_id`, `schedule_id`, `period_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recurring_billings` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `customer` VARCHAR(150) NOT NULL,
    `description` VARCHAR(200) NOT NULL,
    `amount` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
    `interval` VARCHAR(12) NOT NULL DEFAULT 'monthly',
    `next_run` DATETIME(3) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `last_invoiced_at` DATETIME(3) NULL,
    `invoices_generated` INTEGER NOT NULL DEFAULT 0,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `recurring_billings_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sales_quotations` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `customer_id` VARCHAR(36) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `valid_until` DATETIME(3) NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
    `subtotal` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `tax_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `notes` TEXT NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `sales_quotations_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sales_quotation_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `quotation_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `qty` DECIMAL(18, 6) NOT NULL,
    `unit_price` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `tax_category_id` VARCHAR(36) NULL,

    INDEX `sales_quotation_lines_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sales_orders` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `customer_id` VARCHAR(36) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `quotation_id` VARCHAR(36) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `order_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
    `subtotal` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `tax_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `notes` TEXT NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `sales_orders_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    INDEX `sales_orders_tenant_id_company_id_customer_id_idx`(`tenant_id`, `company_id`, `customer_id`),
    UNIQUE INDEX `sales_orders_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sales_order_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `order_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `qty` DECIMAL(18, 6) NOT NULL,
    `unit_price` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `tax_category_id` VARCHAR(36) NULL,
    `shipped_qty` DECIMAL(18, 6) NOT NULL DEFAULT 0,

    INDEX `sales_order_lines_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `shipments` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `order_id` VARCHAR(191) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    `carrier` VARCHAR(100) NULL,
    `tracking_no` VARCHAR(100) NULL,
    `driver_id` VARCHAR(36) NULL,
    `vehicle_id` VARCHAR(36) NULL,
    `delivery_run_id` VARCHAR(36) NULL,
    `received_by` VARCHAR(150) NULL,
    `pod_note` VARCHAR(500) NULL,
    `shipped_at` DATETIME(3) NULL,
    `delivered_at` DATETIME(3) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `shipments_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    UNIQUE INDEX `shipments_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `shipment_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `shipment_id` VARCHAR(191) NOT NULL,
    `order_line_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `qty` DECIMAL(18, 6) NOT NULL,
    `lot_id` VARCHAR(36) NOT NULL DEFAULT '',

    INDEX `shipment_lines_tenant_id_idx`(`tenant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rma_returns` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `customer_id` VARCHAR(36) NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'received',
    `reason` VARCHAR(200) NULL,
    `notes` TEXT NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,

    INDEX `rma_returns_tenant_id_company_id_created_at_idx`(`tenant_id`, `company_id`, `created_at`),
    UNIQUE INDEX `rma_returns_tenant_id_company_id_number_key`(`tenant_id`, `company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rma_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `rma_id` VARCHAR(36) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `serial_number` VARCHAR(120) NULL,
    `qty` DECIMAL(18, 6) NOT NULL DEFAULT 1,
    `disposition` VARCHAR(20) NOT NULL DEFAULT 'restock',
    `unit_cost` DECIMAL(18, 6) NOT NULL DEFAULT 0,

    INDEX `rma_lines_rma_id_idx`(`rma_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `workflow_definitions` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `document_type` VARCHAR(50) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `workflow_definitions_tenant_id_document_type_version_key`(`tenant_id`, `document_type`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `workflow_steps` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `definition_id` VARCHAR(191) NOT NULL,
    `sequence` INTEGER NOT NULL,
    `name` VARCHAR(150) NULL,
    `approver_type` VARCHAR(20) NOT NULL,
    `approver_ref` VARCHAR(64) NOT NULL,
    `condition` JSON NULL,

    INDEX `workflow_steps_tenant_id_idx`(`tenant_id`),
    UNIQUE INDEX `workflow_steps_definition_id_sequence_key`(`definition_id`, `sequence`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `workflow_instances` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `definition_id` VARCHAR(191) NOT NULL,
    `document_type` VARCHAR(50) NOT NULL,
    `document_id` VARCHAR(36) NOT NULL,
    `document_label` VARCHAR(255) NOT NULL DEFAULT '',
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    `current_sequence` INTEGER NOT NULL DEFAULT 1,
    `context` JSON NULL,
    `submitted_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `completed_at` DATETIME(3) NULL,

    INDEX `workflow_instances_tenant_id_status_idx`(`tenant_id`, `status`),
    INDEX `workflow_instances_document_type_document_id_idx`(`document_type`, `document_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `workflow_actions` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `instance_id` VARCHAR(191) NOT NULL,
    `step_sequence` INTEGER NOT NULL,
    `actor_id` VARCHAR(36) NOT NULL,
    `action` VARCHAR(20) NOT NULL,
    `comment` TEXT NULL,
    `acted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `workflow_actions_instance_id_idx`(`instance_id`),
    INDEX `workflow_actions_tenant_id_actor_id_idx`(`tenant_id`, `actor_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `journal_lines` ADD CONSTRAINT `journal_lines_entry_id_fkey` FOREIGN KEY (`entry_id`) REFERENCES `journal_entries`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `journal_lines` ADD CONSTRAINT `journal_lines_account_id_fkey` FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tax_rules` ADD CONSTRAINT `tax_rules_profile_id_fkey` FOREIGN KEY (`profile_id`) REFERENCES `tax_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tax_rules` ADD CONSTRAINT `tax_rules_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `tax_categories`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_invoice_lines` ADD CONSTRAINT `customer_invoice_lines_invoice_id_fkey` FOREIGN KEY (`invoice_id`) REFERENCES `customer_invoices`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_allocations` ADD CONSTRAINT `payment_allocations_payment_id_fkey` FOREIGN KEY (`payment_id`) REFERENCES `ledger_payments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bank_transactions` ADD CONSTRAINT `bank_transactions_bank_account_id_fkey` FOREIGN KEY (`bank_account_id`) REFERENCES `bank_accounts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `checks` ADD CONSTRAINT `checks_bank_account_id_fkey` FOREIGN KEY (`bank_account_id`) REFERENCES `bank_accounts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `budget_lines` ADD CONSTRAINT `budget_lines_budget_id_fkey` FOREIGN KEY (`budget_id`) REFERENCES `budgets`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ecom_order_lines` ADD CONSTRAINT `ecom_order_lines_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `ecom_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `expense_lines` ADD CONSTRAINT `expense_lines_claim_id_fkey` FOREIGN KEY (`claim_id`) REFERENCES `expense_claims`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `depreciation_entries` ADD CONSTRAINT `depreciation_entries_asset_id_fkey` FOREIGN KEY (`asset_id`) REFERENCES `fixed_assets`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `hr_employee_credentials` ADD CONSTRAINT `hr_employee_credentials_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `hr_employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `hr_attendance_events` ADD CONSTRAINT `hr_attendance_events_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `hr_employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `hr_attendance_events` ADD CONSTRAINT `hr_attendance_events_device_id_fkey` FOREIGN KEY (`device_id`) REFERENCES `hr_attendance_devices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `hr_payroll_items` ADD CONSTRAINT `hr_payroll_items_run_id_fkey` FOREIGN KEY (`run_id`) REFERENCES `hr_payroll_runs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `hr_job_applications` ADD CONSTRAINT `hr_job_applications_posting_id_fkey` FOREIGN KEY (`posting_id`) REFERENCES `hr_job_postings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_adjustment_lines` ADD CONSTRAINT `stock_adjustment_lines_adjustment_id_fkey` FOREIGN KEY (`adjustment_id`) REFERENCES `stock_adjustments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_transfer_lines` ADD CONSTRAINT `stock_transfer_lines_transfer_id_fkey` FOREIGN KEY (`transfer_id`) REFERENCES `stock_transfers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_waste_lines` ADD CONSTRAINT `stock_waste_lines_waste_id_fkey` FOREIGN KEY (`waste_id`) REFERENCES `stock_wastes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cycle_count_lines` ADD CONSTRAINT `cycle_count_lines_count_id_fkey` FOREIGN KEY (`count_id`) REFERENCES `cycle_counts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_categories` ADD CONSTRAINT `product_categories_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `product_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `products` ADD CONSTRAINT `products_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `product_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `products` ADD CONSTRAINT `products_uom_id_fkey` FOREIGN KEY (`uom_id`) REFERENCES `units_of_measure`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_variants` ADD CONSTRAINT `product_variants_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_bundle_items` ADD CONSTRAINT `product_bundle_items_parent_product_id_fkey` FOREIGN KEY (`parent_product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_bundle_items` ADD CONSTRAINT `product_bundle_items_component_product_id_fkey` FOREIGN KEY (`component_product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `warehouses` ADD CONSTRAINT `warehouses_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `warehouse_zones` ADD CONSTRAINT `warehouse_zones_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `warehouse_racks` ADD CONSTRAINT `warehouse_racks_zone_id_fkey` FOREIGN KEY (`zone_id`) REFERENCES `warehouse_zones`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `warehouse_shelves` ADD CONSTRAINT `warehouse_shelves_rack_id_fkey` FOREIGN KEY (`rack_id`) REFERENCES `warehouse_racks`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `warehouse_bins` ADD CONSTRAINT `warehouse_bins_shelf_id_fkey` FOREIGN KEY (`shelf_id`) REFERENCES `warehouse_shelves`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bom_lines` ADD CONSTRAINT `bom_lines_bom_id_fkey` FOREIGN KEY (`bom_id`) REFERENCES `bills_of_materials`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `production_orders` ADD CONSTRAINT `production_orders_bom_id_fkey` FOREIGN KEY (`bom_id`) REFERENCES `bills_of_materials`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `routing_operations` ADD CONSTRAINT `routing_operations_bom_id_fkey` FOREIGN KEY (`bom_id`) REFERENCES `bills_of_materials`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `routing_operations` ADD CONSTRAINT `routing_operations_work_center_id_fkey` FOREIGN KEY (`work_center_id`) REFERENCES `work_centers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pos_orders` ADD CONSTRAINT `pos_orders_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `pos_sessions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pos_order_lines` ADD CONSTRAINT `pos_order_lines_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `pos_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pos_payments` ADD CONSTRAINT `pos_payments_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `pos_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_requisition_lines` ADD CONSTRAINT `purchase_requisition_lines_requisition_id_fkey` FOREIGN KEY (`requisition_id`) REFERENCES `purchase_requisitions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_order_lines` ADD CONSTRAINT `purchase_order_lines_po_id_fkey` FOREIGN KEY (`po_id`) REFERENCES `purchase_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `goods_receipts` ADD CONSTRAINT `goods_receipts_po_id_fkey` FOREIGN KEY (`po_id`) REFERENCES `purchase_orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `goods_receipt_lines` ADD CONSTRAINT `goods_receipt_lines_grn_id_fkey` FOREIGN KEY (`grn_id`) REFERENCES `goods_receipts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `goods_receipt_lines` ADD CONSTRAINT `goods_receipt_lines_po_line_id_fkey` FOREIGN KEY (`po_line_id`) REFERENCES `purchase_order_lines`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `revenue_recognition_entries` ADD CONSTRAINT `revenue_recognition_entries_schedule_id_fkey` FOREIGN KEY (`schedule_id`) REFERENCES `revenue_schedules`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales_quotation_lines` ADD CONSTRAINT `sales_quotation_lines_quotation_id_fkey` FOREIGN KEY (`quotation_id`) REFERENCES `sales_quotations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales_order_lines` ADD CONSTRAINT `sales_order_lines_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `sales_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shipments` ADD CONSTRAINT `shipments_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `sales_orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shipment_lines` ADD CONSTRAINT `shipment_lines_shipment_id_fkey` FOREIGN KEY (`shipment_id`) REFERENCES `shipments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shipment_lines` ADD CONSTRAINT `shipment_lines_order_line_id_fkey` FOREIGN KEY (`order_line_id`) REFERENCES `sales_order_lines`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rma_lines` ADD CONSTRAINT `rma_lines_rma_id_fkey` FOREIGN KEY (`rma_id`) REFERENCES `rma_returns`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `workflow_steps` ADD CONSTRAINT `workflow_steps_definition_id_fkey` FOREIGN KEY (`definition_id`) REFERENCES `workflow_definitions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `workflow_instances` ADD CONSTRAINT `workflow_instances_definition_id_fkey` FOREIGN KEY (`definition_id`) REFERENCES `workflow_definitions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `workflow_actions` ADD CONSTRAINT `workflow_actions_instance_id_fkey` FOREIGN KEY (`instance_id`) REFERENCES `workflow_instances`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
