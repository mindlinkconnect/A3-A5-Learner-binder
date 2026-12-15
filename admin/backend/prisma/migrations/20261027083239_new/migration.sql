/*
  Warnings:

  - A unique constraint covering the columns `[tenant_id,client_uuid]` on the table `pos_orders` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE `ai_usage_plans` ADD COLUMN `features` JSON NULL;

-- AlterTable
ALTER TABLE `ecom_orders` ADD COLUMN `cancelled_at` DATETIME(3) NULL,
    ADD COLUMN `fulfilled_at` DATETIME(3) NULL,
    ADD COLUMN `paid_at` DATETIME(3) NULL,
    ADD COLUMN `refunded_at` DATETIME(3) NULL,
    ADD COLUMN `tracking_token` VARCHAR(64) NULL;

-- AlterTable
ALTER TABLE `hr_attendance_devices` ADD COLUMN `cap_pin` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `hr_employee_credentials` ADD COLUMN `consent_at` DATETIME(3) NULL,
    ADD COLUMN `pin_hash` VARCHAR(100) NULL;

-- AlterTable
ALTER TABLE `hr_payroll_items` ADD COLUMN `thirteenth` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `tips` DECIMAL(18, 2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `hr_payroll_runs` ADD COLUMN `payout_entry_id` VARCHAR(36) NULL;

-- AlterTable
ALTER TABLE `pos_order_lines` ADD COLUMN `course` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `fired_at` DATETIME(3) NULL,
    ADD COLUMN `kitchen_status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    ADD COLUMN `modifier_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    ADD COLUMN `note` VARCHAR(255) NULL,
    ADD COLUMN `seat` INTEGER NULL,
    ADD COLUMN `source` VARCHAR(10) NULL,
    ADD COLUMN `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    ADD COLUMN `vat_exempt` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    ADD COLUMN `void_reason` VARCHAR(255) NULL,
    ADD COLUMN `voided_by` VARCHAR(36) NULL,
    ADD COLUMN `wasted` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `pos_orders` ADD COLUMN `channel_id` VARCHAR(36) NULL,
    ADD COLUMN `client_uuid` VARCHAR(64) NULL,
    ADD COLUMN `closed_at` DATETIME(3) NULL,
    ADD COLUMN `covers` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `delivered_accuracy` INTEGER NULL,
    ADD COLUMN `delivered_at` DATETIME(3) NULL,
    ADD COLUMN `delivered_lat` DECIMAL(9, 6) NULL,
    ADD COLUMN `delivered_lng` DECIMAL(9, 6) NULL,
    ADD COLUMN `delivery` JSON NULL,
    ADD COLUMN `delivery_status` VARCHAR(12) NULL,
    ADD COLUMN `discount_approved_by` VARCHAR(36) NULL,
    ADD COLUMN `discount_reason` VARCHAR(120) NULL,
    ADD COLUMN `driver_id` VARCHAR(36) NULL,
    ADD COLUMN `external_ref` VARCHAR(80) NULL,
    ADD COLUMN `note` VARCHAR(255) NULL,
    ADD COLUMN `order_type` VARCHAR(20) NOT NULL DEFAULT 'takeaway',
    ADD COLUMN `rounding` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    ADD COLUMN `server_id` VARCHAR(36) NULL,
    ADD COLUMN `service_charge` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    ADD COLUMN `statutory` JSON NULL,
    ADD COLUMN `table_id` VARCHAR(36) NULL,
    ADD COLUMN `tip_total` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    ADD COLUMN `track_token` VARCHAR(40) NULL;

-- AlterTable
ALTER TABLE `pos_payments` ADD COLUMN `tip` DECIMAL(18, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `pos_sessions` ADD COLUMN `paid_in` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    ADD COLUMN `paid_out` DECIMAL(18, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `purchase_order_lines` ADD COLUMN `supplier_qty` DECIMAL(18, 6) NULL;

-- AlterTable
ALTER TABLE `purchase_orders` ADD COLUMN `sent_at` DATETIME(3) NULL,
    ADD COLUMN `supplier_note` TEXT NULL,
    ADD COLUMN `supplier_promised_date` DATETIME(3) NULL,
    ADD COLUMN `supplier_responded_at` DATETIME(3) NULL,
    ADD COLUMN `supplier_response` VARCHAR(20) NULL,
    ADD COLUMN `supplier_token` VARCHAR(64) NULL;

-- AlterTable
ALTER TABLE `recurring_billings` ADD COLUMN `customer_id` VARCHAR(36) NULL,
    ADD COLUMN `last_invoice_id` VARCHAR(36) NULL;

-- CreateTable
CREATE TABLE `bank_settlements` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `source` VARCHAR(12) NOT NULL,
    `channel_id` VARCHAR(36) NULL,
    `payer` VARCHAR(80) NOT NULL,
    `bank_account_id` VARCHAR(36) NOT NULL,
    `payout_date` DATETIME(3) NOT NULL,
    `reference` VARCHAR(80) NULL,
    `gross` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `fees` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `net` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `status` VARCHAR(10) NOT NULL DEFAULT 'draft',
    `journal_entry_id` VARCHAR(36) NULL,
    `bank_transaction_id` VARCHAR(36) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `bank_settlements_tenant_id_company_id_payout_date_idx`(`tenant_id`, `company_id`, `payout_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bank_settlement_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `settlement_id` VARCHAR(191) NOT NULL,
    `row_date` DATETIME(3) NULL,
    `reference` VARCHAR(80) NULL,
    `gross` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `fee` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `net` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `match_type` VARCHAR(10) NULL,
    `match_id` VARCHAR(36) NULL,
    `matched_amount` DECIMAL(18, 2) NULL,
    `note` VARCHAR(160) NULL,

    INDEX `bank_settlement_lines_settlement_id_idx`(`settlement_id`),
    INDEX `bank_settlement_lines_tenant_id_match_type_match_id_idx`(`tenant_id`, `match_type`, `match_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_payroll_remittances` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `agency` VARCHAR(30) NOT NULL,
    `year` INTEGER NOT NULL,
    `month` INTEGER NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `paid_on` DATETIME(3) NOT NULL,
    `reference` VARCHAR(80) NULL,
    `account_id` VARCHAR(36) NULL,
    `journal_entry_id` VARCHAR(36) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `hr_payroll_remittances_tenant_id_company_id_year_month_idx`(`tenant_id`, `company_id`, `year`, `month`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inv_branch_orders` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `number` VARCHAR(40) NOT NULL,
    `branch_warehouse_id` VARCHAR(36) NOT NULL,
    `commissary_warehouse_id` VARCHAR(36) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'submitted',
    `needed_by` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `driver` VARCHAR(120) NULL,
    `vehicle` VARCHAR(60) NULL,
    `short` BOOLEAN NOT NULL DEFAULT false,
    `created_by` VARCHAR(36) NOT NULL,
    `dispatched_by` VARCHAR(36) NULL,
    `dispatched_at` DATETIME(3) NULL,
    `received_by` VARCHAR(36) NULL,
    `received_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `inv_branch_orders_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    INDEX `inv_branch_orders_tenant_id_branch_warehouse_id_idx`(`tenant_id`, `branch_warehouse_id`),
    INDEX `inv_branch_orders_tenant_id_commissary_warehouse_id_idx`(`tenant_id`, `commissary_warehouse_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inv_branch_order_lines` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `order_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `qty_ordered` DECIMAL(18, 4) NOT NULL,
    `qty_sent` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `qty_received` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `unit_cost` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `note` VARCHAR(255) NULL,

    INDEX `inv_branch_order_lines_order_id_idx`(`order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_cash_movements` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `session_id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `amount` DECIMAL(18, 4) NOT NULL,
    `reason` VARCHAR(255) NOT NULL,
    `account_id` VARCHAR(36) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pos_cash_movements_tenant_id_session_id_idx`(`tenant_id`, `session_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_order_line_modifiers` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `line_id` VARCHAR(191) NOT NULL,
    `modifier_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `price` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `qty` DECIMAL(18, 6) NOT NULL DEFAULT 1,
    `product_id` VARCHAR(36) NULL,

    INDEX `pos_order_line_modifiers_line_id_idx`(`line_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dining_tables` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `warehouse_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(50) NOT NULL,
    `area` VARCHAR(50) NOT NULL DEFAULT 'Main',
    `seats` INTEGER NOT NULL DEFAULT 4,
    `shape` VARCHAR(20) NOT NULL DEFAULT 'square',
    `pos_x` INTEGER NOT NULL DEFAULT 0,
    `pos_y` INTEGER NOT NULL DEFAULT 0,
    `status` VARCHAR(20) NOT NULL DEFAULT 'free',
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `order_token` VARCHAR(40) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `dining_tables_tenant_id_company_id_warehouse_id_idx`(`tenant_id`, `company_id`, `warehouse_id`),
    INDEX `dining_tables_order_token_idx`(`order_token`),
    UNIQUE INDEX `dining_tables_tenant_id_company_id_warehouse_id_name_key`(`tenant_id`, `company_id`, `warehouse_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_modifier_groups` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `name` VARCHAR(100) NOT NULL,
    `min_select` INTEGER NOT NULL DEFAULT 0,
    `max_select` INTEGER NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `pos_modifier_groups_tenant_id_company_id_idx`(`tenant_id`, `company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_modifiers` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `price` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `product_id` VARCHAR(36) NULL,
    `qty` DECIMAL(18, 6) NOT NULL DEFAULT 1,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `sort` INTEGER NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,

    INDEX `pos_modifiers_group_id_idx`(`group_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_product_modifier_groups` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `sort` INTEGER NOT NULL DEFAULT 0,

    INDEX `pos_product_modifier_groups_tenant_id_product_id_idx`(`tenant_id`, `product_id`),
    UNIQUE INDEX `pos_product_modifier_groups_product_id_group_id_key`(`product_id`, `group_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_devices` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `warehouse_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `platform` VARCHAR(20) NOT NULL DEFAULT 'web',
    `app_version` VARCHAR(40) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `last_seen_at` DATETIME(3) NULL,
    `queue_length` INTEGER NOT NULL DEFAULT 0,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `retired_at` DATETIME(3) NULL,

    INDEX `pos_devices_tenant_id_company_id_warehouse_id_idx`(`tenant_id`, `company_id`, `warehouse_id`),
    UNIQUE INDEX `pos_devices_tenant_id_company_id_name_key`(`tenant_id`, `company_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `kitchen_stations` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `warehouse_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `kind` VARCHAR(20) NOT NULL DEFAULT 'prep',
    `category_ids` JSON NULL,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `warn_minutes` INTEGER NOT NULL DEFAULT 8,
    `late_minutes` INTEGER NOT NULL DEFAULT 15,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `kitchen_stations_tenant_id_company_id_warehouse_id_idx`(`tenant_id`, `company_id`, `warehouse_id`),
    UNIQUE INDEX `kitchen_stations_tenant_id_company_id_warehouse_id_name_key`(`tenant_id`, `company_id`, `warehouse_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_printers` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `warehouse_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `role` VARCHAR(20) NOT NULL,
    `address` VARCHAR(100) NOT NULL,
    `port` INTEGER NOT NULL DEFAULT 9100,
    `width` INTEGER NOT NULL DEFAULT 42,
    `station_id` VARCHAR(36) NULL,
    `opens_drawer` BOOLEAN NOT NULL DEFAULT false,
    `auto_print` BOOLEAN NOT NULL DEFAULT true,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `last_printed_at` DATETIME(3) NULL,
    `last_error` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `pos_printers_tenant_id_company_id_warehouse_id_idx`(`tenant_id`, `company_id`, `warehouse_id`),
    UNIQUE INDEX `pos_printers_tenant_id_company_id_warehouse_id_name_key`(`tenant_id`, `company_id`, `warehouse_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_fiscal_records` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `order_id` VARCHAR(36) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `seq` INTEGER NOT NULL,
    `prev_hash` CHAR(64) NOT NULL,
    `hash` CHAR(64) NOT NULL,
    `payload` JSON NOT NULL,
    `amount` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `connector` VARCHAR(40) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    `fiscal_id` VARCHAR(120) NULL,
    `signature` TEXT NULL,
    `qr` TEXT NULL,
    `lines` JSON NULL,
    `error` VARCHAR(255) NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `pos_fiscal_records_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    INDEX `pos_fiscal_records_company_id_created_at_idx`(`company_id`, `created_at`),
    UNIQUE INDEX `pos_fiscal_records_order_id_kind_key`(`order_id`, `kind`),
    UNIQUE INDEX `pos_fiscal_records_company_id_seq_key`(`company_id`, `seq`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_card_terminals` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `connector` VARCHAR(40) NOT NULL,
    `url` VARCHAR(255) NOT NULL,
    `secret` TEXT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `last_used_at` DATETIME(3) NULL,
    `last_error` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `pos_card_terminals_tenant_id_company_id_warehouse_id_idx`(`tenant_id`, `company_id`, `warehouse_id`),
    UNIQUE INDEX `pos_card_terminals_company_id_warehouse_id_name_key`(`company_id`, `warehouse_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_card_charges` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `terminal_id` VARCHAR(36) NOT NULL,
    `session_id` VARCHAR(36) NOT NULL,
    `amount` DECIMAL(18, 4) NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    `provider_ref` VARCHAR(120) NULL,
    `auth_code` VARCHAR(40) NULL,
    `card_brand` VARCHAR(30) NULL,
    `last4` VARCHAR(4) NULL,
    `message` VARCHAR(255) NULL,
    `order_id` VARCHAR(36) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `pos_card_charges_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    INDEX `pos_card_charges_order_id_idx`(`order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_gl_pending` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `order_id` VARCHAR(36) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `lines` JSON NOT NULL,
    `batch_id` VARCHAR(36) NULL,
    `error` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pos_gl_pending_company_id_batch_id_created_at_idx`(`company_id`, `batch_id`, `created_at`),
    UNIQUE INDEX `pos_gl_pending_order_id_kind_key`(`order_id`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_reservations` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `phone` VARCHAR(30) NULL,
    `party_size` INTEGER NOT NULL,
    `at` DATETIME(3) NOT NULL,
    `table_id` VARCHAR(36) NULL,
    `status` VARCHAR(12) NOT NULL,
    `quoted_minutes` INTEGER NULL,
    `notes` VARCHAR(255) NULL,
    `order_id` VARCHAR(36) NULL,
    `seated_at` DATETIME(3) NULL,
    `confirmed_at` DATETIME(3) NULL,
    `reminded_at` DATETIME(3) NULL,
    `notified_at` DATETIME(3) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `pos_reservations_tenant_id_company_id_warehouse_id_at_idx`(`tenant_id`, `company_id`, `warehouse_id`, `at`),
    INDEX `pos_reservations_table_id_at_idx`(`table_id`, `at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_gift_cards` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `code` VARCHAR(20) NOT NULL,
    `initial` DECIMAL(18, 4) NOT NULL,
    `balance` DECIMAL(18, 4) NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'active',
    `customer_id` VARCHAR(36) NULL,
    `expires_at` DATETIME(3) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `pos_gift_cards_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_gift_card_txs` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `card_id` VARCHAR(36) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `amount` DECIMAL(18, 4) NOT NULL,
    `order_id` VARCHAR(36) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pos_gift_card_txs_card_id_idx`(`card_id`),
    INDEX `pos_gift_card_txs_order_id_idx`(`order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_loyalty` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `customer_id` VARCHAR(36) NOT NULL,
    `points` INTEGER NOT NULL DEFAULT 0,
    `lifetime` INTEGER NOT NULL DEFAULT 0,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `pos_loyalty_company_id_customer_id_key`(`company_id`, `customer_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_loyalty_txs` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `customer_id` VARCHAR(36) NOT NULL,
    `order_id` VARCHAR(36) NULL,
    `kind` VARCHAR(10) NOT NULL,
    `points` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pos_loyalty_txs_customer_id_idx`(`customer_id`),
    INDEX `pos_loyalty_txs_order_id_idx`(`order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_delivery_zones` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `warehouse_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `areas` JSON NOT NULL,
    `fee` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `min_order` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    `eta_minutes` INTEGER NOT NULL DEFAULT 45,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `pos_delivery_zones_tenant_id_company_id_warehouse_id_idx`(`tenant_id`, `company_id`, `warehouse_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_order_channels` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `warehouse_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `key_hash` VARCHAR(64) NOT NULL,
    `key_hint` VARCHAR(8) NOT NULL,
    `prices` VARCHAR(10) NOT NULL DEFAULT 'menu',
    `auto_fire` BOOLEAN NOT NULL DEFAULT true,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `last_order_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pos_order_channels_key_hash_idx`(`key_hash`),
    INDEX `pos_order_channels_tenant_id_company_id_warehouse_id_idx`(`tenant_id`, `company_id`, `warehouse_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_driver_locations` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `driver_id` VARCHAR(36) NOT NULL,
    `lat` DECIMAL(9, 6) NOT NULL,
    `lng` DECIMAL(9, 6) NOT NULL,
    `accuracy` INTEGER NULL,
    `heading` INTEGER NULL,
    `speed` DECIMAL(6, 2) NULL,
    `recorded_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pos_driver_locations_company_id_driver_id_recorded_at_idx`(`company_id`, `driver_id`, `recorded_at`),
    INDEX `pos_driver_locations_recorded_at_idx`(`recorded_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pos_guest_messages` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `warehouse_id` VARCHAR(36) NULL,
    `kind` VARCHAR(20) NOT NULL,
    `to` VARCHAR(30) NOT NULL,
    `body` VARCHAR(640) NOT NULL,
    `status` VARCHAR(10) NOT NULL,
    `error` VARCHAR(255) NULL,
    `ref_type` VARCHAR(30) NULL,
    `ref_id` VARCHAR(36) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pos_guest_messages_company_id_created_at_idx`(`company_id`, `created_at`),
    INDEX `pos_guest_messages_ref_id_idx`(`ref_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vision_hubs` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `warehouse_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `key_hash` VARCHAR(64) NOT NULL,
    `key_prefix` VARCHAR(16) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `last_seq` INTEGER NOT NULL DEFAULT 0,
    `last_seen_at` DATETIME(3) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `vision_hubs_key_hash_key`(`key_hash`),
    INDEX `vision_hubs_tenant_id_company_id_warehouse_id_idx`(`tenant_id`, `company_id`, `warehouse_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vision_cameras` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `warehouse_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `stream_url` VARCHAR(500) NOT NULL,
    `snapshot_url` VARCHAR(500) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `vision_cameras_tenant_id_company_id_warehouse_id_name_key`(`tenant_id`, `company_id`, `warehouse_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vision_zones` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `camera_id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `table_id` VARCHAR(36) NULL,
    `polygon` JSON NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `people` INTEGER NOT NULL DEFAULT 0,
    `staff` BOOLEAN NOT NULL DEFAULT false,
    `occupied_since` DATETIME(3) NULL,
    `empty_since` DATETIME(3) NULL,
    `last_event_at` DATETIME(3) NULL,
    `visit_id` VARCHAR(36) NULL,

    INDEX `vision_zones_tenant_id_camera_id_idx`(`tenant_id`, `camera_id`),
    INDEX `vision_zones_tenant_id_table_id_idx`(`tenant_id`, `table_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `table_visits` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `warehouse_id` VARCHAR(36) NOT NULL,
    `table_id` VARCHAR(36) NOT NULL,
    `zone_id` VARCHAR(36) NOT NULL,
    `seated_at` DATETIME(3) NOT NULL,
    `first_approach_at` DATETIME(3) NULL,
    `left_at` DATETIME(3) NULL,
    `max_people` INTEGER NOT NULL DEFAULT 0,
    `status` VARCHAR(20) NOT NULL DEFAULT 'open',

    INDEX `table_visits_tenant_id_company_id_warehouse_id_seated_at_idx`(`tenant_id`, `company_id`, `warehouse_id`, `seated_at`),
    INDEX `table_visits_tenant_id_table_id_status_idx`(`tenant_id`, `table_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vision_counts` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `warehouse_id` VARCHAR(36) NOT NULL,
    `zone_id` VARCHAR(36) NOT NULL,
    `bucket_start` DATETIME(3) NOT NULL,
    `entered` INTEGER NOT NULL DEFAULT 0,
    `exited` INTEGER NOT NULL DEFAULT 0,
    `queue_max` INTEGER NOT NULL DEFAULT 0,
    `queue_sum` INTEGER NOT NULL DEFAULT 0,
    `queue_samples` INTEGER NOT NULL DEFAULT 0,

    INDEX `vision_counts_tenant_id_company_id_warehouse_id_bucket_start_idx`(`tenant_id`, `company_id`, `warehouse_id`, `bucket_start`),
    UNIQUE INDEX `vision_counts_zone_id_bucket_start_key`(`zone_id`, `bucket_start`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `ecom_orders_tracking_token_idx` ON `ecom_orders`(`tracking_token`);

-- CreateIndex
CREATE INDEX `pos_orders_tenant_id_table_id_status_idx` ON `pos_orders`(`tenant_id`, `table_id`, `status`);

-- CreateIndex
CREATE INDEX `pos_orders_track_token_idx` ON `pos_orders`(`track_token`);

-- CreateIndex
CREATE UNIQUE INDEX `pos_orders_tenant_id_client_uuid_key` ON `pos_orders`(`tenant_id`, `client_uuid`);

-- CreateIndex
CREATE INDEX `purchase_orders_supplier_token_idx` ON `purchase_orders`(`supplier_token`);

-- AddForeignKey
ALTER TABLE `bank_settlement_lines` ADD CONSTRAINT `bank_settlement_lines_settlement_id_fkey` FOREIGN KEY (`settlement_id`) REFERENCES `bank_settlements`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inv_branch_order_lines` ADD CONSTRAINT `inv_branch_order_lines_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `inv_branch_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pos_cash_movements` ADD CONSTRAINT `pos_cash_movements_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `pos_sessions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pos_order_line_modifiers` ADD CONSTRAINT `pos_order_line_modifiers_line_id_fkey` FOREIGN KEY (`line_id`) REFERENCES `pos_order_lines`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pos_modifiers` ADD CONSTRAINT `pos_modifiers_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `pos_modifier_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pos_product_modifier_groups` ADD CONSTRAINT `pos_product_modifier_groups_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `pos_modifier_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vision_zones` ADD CONSTRAINT `vision_zones_camera_id_fkey` FOREIGN KEY (`camera_id`) REFERENCES `vision_cameras`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- RenameIndex
ALTER TABLE `pos_order_lines` RENAME INDEX `pos_order_lines_order_id_fkey` TO `pos_order_lines_order_id_idx`;
