-- AlterTable
ALTER TABLE `hr_employees` ADD COLUMN `address` TEXT NULL,
    ADD COLUMN `bank_account_no` VARCHAR(50) NULL,
    ADD COLUMN `birth_date` DATE NULL,
    ADD COLUMN `birth_place` VARCHAR(150) NULL,
    ADD COLUMN `civil_status` VARCHAR(20) NULL,
    ADD COLUMN `contact_name` VARCHAR(150) NULL,
    ADD COLUMN `contact_phone` VARCHAR(50) NULL,
    ADD COLUMN `contact_relation` VARCHAR(50) NULL,
    ADD COLUMN `date_probi` DATE NULL,
    ADD COLUMN `date_regular` DATE NULL,
    ADD COLUMN `date_resigned` DATE NULL,
    ADD COLUMN `emp_status_id` VARCHAR(36) NULL,
    ADD COLUMN `gender` VARCHAR(20) NULL,
    ADD COLUMN `leave_credits` DECIMAL(6, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `location_id` VARCHAR(36) NULL,
    ADD COLUMN `middle_name` VARCHAR(100) NULL,
    ADD COLUMN `pagibig_no` VARCHAR(30) NULL,
    ADD COLUMN `pay_type` VARCHAR(20) NOT NULL DEFAULT 'semi_monthly',
    ADD COLUMN `philhealth_no` VARCHAR(30) NULL,
    ADD COLUMN `photo_url` VARCHAR(500) NULL,
    ADD COLUMN `position_id` VARCHAR(36) NULL,
    ADD COLUMN `rate_type` VARCHAR(20) NOT NULL DEFAULT 'monthly',
    ADD COLUMN `sss_no` VARCHAR(30) NULL,
    ADD COLUMN `suffix` VARCHAR(20) NULL,
    ADD COLUMN `tax_code` VARCHAR(20) NOT NULL DEFAULT '',
    ADD COLUMN `timelog_type` VARCHAR(20) NOT NULL DEFAULT 'fixed',
    ADD COLUMN `tin` VARCHAR(30) NULL;

-- AlterTable
ALTER TABLE `hr_leave_requests` ADD COLUMN `half_day` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `requested_by` VARCHAR(36) NULL;

-- AlterTable
ALTER TABLE `hr_payroll_items` ADD COLUMN `absent_amount` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `absent_count` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `add_nontaxable` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `add_taxable` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `basic_amount` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `basic_count` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `breakdown` JSON NULL,
    ADD COLUMN `daily_rate` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    ADD COLUMN `deduct_nontaxable` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `deduct_taxable` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `department_id` VARCHAR(36) NULL,
    ADD COLUMN `gov_base` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `holiday_amount` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `holiday_count` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `hourly_rate` DECIMAL(18, 4) NOT NULL DEFAULT 0,
    ADD COLUMN `incentive` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `late_amount` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `late_minutes` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `leave_amount` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `leave_count` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `location_id` VARCHAR(36) NULL,
    ADD COLUMN `other_loans` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `otns_amount` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `pagibig_ee` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `pagibig_er` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `pagibig_loan` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `philhealth_ee` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `philhealth_er` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `position_id` VARCHAR(36) NULL,
    ADD COLUMN `premium` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `rate_type` VARCHAR(20) NULL,
    ADD COLUMN `salary_rate` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `service_charge` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `sss_ec` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `sss_ee` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `sss_er` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `sss_loan` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `taxable_income` DECIMAL(18, 2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `hr_payroll_runs` ADD COLUMN `approved_at` DATETIME(3) NULL,
    ADD COLUMN `approved_by` VARCHAR(36) NULL,
    ADD COLUMN `computed_at` DATETIME(3) NULL,
    ADD COLUMN `cutoff_id` VARCHAR(36) NULL,
    ADD COLUMN `journal_entry_id` VARCHAR(36) NULL,
    ADD COLUMN `location_id` VARCHAR(36) NULL,
    ADD COLUMN `paid_at` DATETIME(3) NULL,
    MODIFY `period_code` VARCHAR(10) NULL;

-- CreateTable
CREATE TABLE `hr_employee_rates` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `employee_id` VARCHAR(36) NOT NULL,
    `salary_rate` DECIMAL(18, 2) NOT NULL,
    `gov_base` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `date_effective` DATE NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `hr_employee_rates_employee_id_date_effective_idx`(`employee_id`, `date_effective`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_employee_allowances` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `employee_id` VARCHAR(36) NOT NULL,
    `type_id` VARCHAR(36) NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `basis` VARCHAR(10) NOT NULL DEFAULT 'monthly',
    `taxable` BOOLEAN NOT NULL DEFAULT false,
    `date_effective` DATE NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `hr_employee_allowances_employee_id_idx`(`employee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_employee_dependents` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `employee_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `relation` VARCHAR(50) NULL,
    `birth_date` DATE NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `hr_employee_dependents_employee_id_idx`(`employee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_schedules` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `employee_id` VARCHAR(36) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `date_from` DATE NOT NULL,
    `date_to` DATE NOT NULL,
    `time_start` VARCHAR(5) NOT NULL,
    `time_end` VARCHAR(5) NOT NULL,
    `place` VARCHAR(200) NULL,
    `reason` TEXT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'approved',
    `requested_by` VARCHAR(36) NULL,
    `decided_by` VARCHAR(36) NULL,
    `decided_at` DATETIME(3) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `hr_schedules_tenant_id_company_id_kind_status_idx`(`tenant_id`, `company_id`, `kind`, `status`),
    INDEX `hr_schedules_employee_id_date_from_date_to_idx`(`employee_id`, `date_from`, `date_to`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_lookups` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `kind` VARCHAR(20) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `sort` INTEGER NOT NULL DEFAULT 0,
    `meta` JSON NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `hr_lookups_tenant_id_company_id_kind_name_key`(`tenant_id`, `company_id`, `kind`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_payroll_settings` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `rot_pct` DECIMAL(6, 4) NOT NULL DEFAULT 0.25,
    `sot_pct` DECIMAL(6, 4) NOT NULL DEFAULT 0.30,
    `nd_pct` DECIMAL(6, 4) NOT NULL DEFAULT 0.10,
    `nd_from` VARCHAR(5) NOT NULL DEFAULT '22:00',
    `nd_to` VARCHAR(5) NOT NULL DEFAULT '06:00',
    `rd_pct` DECIMAL(6, 4) NOT NULL DEFAULT 0.30,
    `shrd_pct` DECIMAL(6, 4) NOT NULL DEFAULT 0.50,
    `hours_per_day` INTEGER NOT NULL DEFAULT 8,
    `absent_basis` VARCHAR(10) NOT NULL DEFAULT 'daily',
    `late_basis` VARCHAR(10) NOT NULL DEFAULT 'minutes',
    `late_pct` DECIMAL(6, 4) NOT NULL DEFAULT 1,
    `late_grace_count` INTEGER NOT NULL DEFAULT 3,
    `late_grace_minutes` INTEGER NOT NULL DEFAULT 15,
    `late_rule_type` VARCHAR(12) NOT NULL DEFAULT 'consecutive',
    `late_rule_count` INTEGER NOT NULL DEFAULT 3,
    `late_rule_minutes` INTEGER NOT NULL DEFAULT 15,
    `late_equiv_unit` VARCHAR(5) NOT NULL DEFAULT 'day',
    `late_equiv_absent` DECIMAL(6, 2) NOT NULL DEFAULT 1,
    `late_equiv_max` INTEGER NOT NULL DEFAULT 1,
    `flexi_minutes` INTEGER NOT NULL DEFAULT 30,
    `ot_min_hours` INTEGER NOT NULL DEFAULT 1,
    `ot_step_minutes` INTEGER NOT NULL DEFAULT 30,
    `philhealth_rate` DECIMAL(6, 3) NOT NULL DEFAULT 5,
    `philhealth_ee_pct` DECIMAL(6, 3) NOT NULL DEFAULT 50,
    `philhealth_er_pct` DECIMAL(6, 3) NOT NULL DEFAULT 50,
    `philhealth_floor` DECIMAL(18, 2) NOT NULL DEFAULT 10000,
    `philhealth_ceiling` DECIMAL(18, 2) NOT NULL DEFAULT 100000,
    `pagibig_ee` DECIMAL(18, 2) NOT NULL DEFAULT 200,
    `pagibig_er` DECIMAL(18, 2) NOT NULL DEFAULT 200,
    `service_charge_pct` DECIMAL(6, 3) NOT NULL DEFAULT 85,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `hr_payroll_settings_tenant_id_company_id_key`(`tenant_id`, `company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_sss_brackets` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `salary_from` DECIMAL(18, 2) NOT NULL,
    `salary_to` DECIMAL(18, 2) NOT NULL,
    `msc` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `ee_share` DECIMAL(18, 2) NOT NULL,
    `er_share` DECIMAL(18, 2) NOT NULL,
    `mpf_ee` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `mpf_er` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `ec` DECIMAL(18, 2) NOT NULL DEFAULT 0,

    INDEX `hr_sss_brackets_tenant_id_company_id_salary_from_idx`(`tenant_id`, `company_id`, `salary_from`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_tax_brackets` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `pay_type` VARCHAR(20) NOT NULL,
    `tax_code` VARCHAR(20) NOT NULL DEFAULT '',
    `salary` DECIMAL(18, 2) NOT NULL,
    `percentage` DECIMAL(7, 4) NOT NULL,
    `exemption` DECIMAL(18, 2) NOT NULL DEFAULT 0,

    INDEX `hr_tax_brackets_tenant_id_company_id_pay_type_tax_code_salar_idx`(`tenant_id`, `company_id`, `pay_type`, `tax_code`, `salary`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_govt_schedules` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `location_id` VARCHAR(36) NULL,
    `department_id` VARCHAR(36) NULL,
    `emp_status_id` VARCHAR(36) NULL,
    `sss_period` VARCHAR(10) NOT NULL DEFAULT 'second',
    `philhealth_period` VARCHAR(10) NOT NULL DEFAULT 'second',
    `pagibig_period` VARCHAR(10) NOT NULL DEFAULT 'second',

    INDEX `hr_govt_schedules_tenant_id_company_id_idx`(`tenant_id`, `company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_late_rules` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `location_id` VARCHAR(36) NULL,
    `position_id` VARCHAR(36) NULL,
    `late_from` INTEGER NOT NULL,
    `late_to` INTEGER NOT NULL,
    `late_equal` INTEGER NOT NULL,

    INDEX `hr_late_rules_tenant_id_company_id_idx`(`tenant_id`, `company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_holidays` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `name` VARCHAR(150) NOT NULL,
    `date` DATE NOT NULL,
    `type` VARCHAR(10) NOT NULL,
    `absent_pct` DECIMAL(6, 2) NOT NULL,
    `present_pct` DECIMAL(6, 2) NOT NULL,
    `location_id` VARCHAR(36) NULL,
    `position_id` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,

    INDEX `hr_holidays_tenant_id_company_id_date_idx`(`tenant_id`, `company_id`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_cutoffs` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `pay_type` VARCHAR(20) NOT NULL,
    `year` INTEGER NOT NULL,
    `month` INTEGER NOT NULL,
    `period` VARCHAR(10) NOT NULL,
    `date_from` DATE NOT NULL,
    `date_to` DATE NOT NULL,
    `pay_date` DATE NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `hr_cutoffs_tenant_id_company_id_pay_type_year_month_period_key`(`tenant_id`, `company_id`, `pay_type`, `year`, `month`, `period`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_loans` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `employee_id` VARCHAR(36) NOT NULL,
    `type_id` VARCHAR(36) NOT NULL,
    `period` VARCHAR(10) NULL,
    `date_from` DATE NOT NULL,
    `date_to` DATE NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `amortization` DECIMAL(18, 2) NOT NULL,
    `amount_paid` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `balance` DECIMAL(18, 2) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `notes` VARCHAR(255) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `hr_loans_tenant_id_company_id_employee_id_status_idx`(`tenant_id`, `company_id`, `employee_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_loan_payments` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `loan_id` VARCHAR(36) NOT NULL,
    `payroll_item_id` VARCHAR(36) NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `hr_loan_payments_loan_id_payroll_item_id_key`(`loan_id`, `payroll_item_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_pay_adjustments` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `cutoff_id` VARCHAR(36) NOT NULL,
    `employee_id` VARCHAR(36) NOT NULL,
    `kind` VARCHAR(12) NOT NULL DEFAULT 'adjustment',
    `direction` VARCHAR(6) NOT NULL DEFAULT 'add',
    `taxable` BOOLEAN NOT NULL DEFAULT true,
    `amount` DECIMAL(18, 2) NOT NULL,
    `description` VARCHAR(255) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `hr_pay_adjustments_tenant_id_company_id_cutoff_id_idx`(`tenant_id`, `company_id`, `cutoff_id`),
    INDEX `hr_pay_adjustments_employee_id_idx`(`employee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_service_charges` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `location_id` VARCHAR(36) NOT NULL,
    `date` DATE NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `notes` VARCHAR(255) NULL,
    `created_by` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `hr_service_charges_tenant_id_company_id_location_id_date_key`(`tenant_id`, `company_id`, `location_id`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `hr_employees_user_id_idx` ON `hr_employees`(`user_id`);

-- CreateIndex
CREATE INDEX `hr_payroll_runs_tenant_id_company_id_cutoff_id_idx` ON `hr_payroll_runs`(`tenant_id`, `company_id`, `cutoff_id`);

-- AddForeignKey
ALTER TABLE `hr_employee_rates` ADD CONSTRAINT `hr_employee_rates_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `hr_employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `hr_employee_allowances` ADD CONSTRAINT `hr_employee_allowances_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `hr_employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `hr_employee_dependents` ADD CONSTRAINT `hr_employee_dependents_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `hr_employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `hr_schedules` ADD CONSTRAINT `hr_schedules_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `hr_employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `hr_loan_payments` ADD CONSTRAINT `hr_loan_payments_loan_id_fkey` FOREIGN KEY (`loan_id`) REFERENCES `hr_loans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `hr_loan_payments` ADD CONSTRAINT `hr_loan_payments_payroll_item_id_fkey` FOREIGN KEY (`payroll_item_id`) REFERENCES `hr_payroll_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: the old free-text position / employment_type become company lookups, then the text columns go.
INSERT INTO `hr_lookups` (`id`, `tenant_id`, `company_id`, `kind`, `name`, `sort`, `updated_at`)
SELECT UUID(), t.tenant_id, t.company_id, 'position', t.name, 0, CURRENT_TIMESTAMP(3)
FROM (SELECT DISTINCT `tenant_id`, `company_id`, TRIM(`position`) AS name FROM `hr_employees` WHERE `position` IS NOT NULL AND TRIM(`position`) <> '') t;
UPDATE `hr_employees` e JOIN `hr_lookups` l
  ON l.tenant_id = e.tenant_id AND l.company_id = e.company_id AND l.kind = 'position' AND l.name = TRIM(e.position)
SET e.position_id = l.id;
INSERT INTO `hr_lookups` (`id`, `tenant_id`, `company_id`, `kind`, `name`, `sort`, `updated_at`)
SELECT UUID(), t.tenant_id, t.company_id, 'emp_status', t.name, 0, CURRENT_TIMESTAMP(3)
FROM (SELECT DISTINCT `tenant_id`, `company_id`, TRIM(`employment_type`) AS name FROM `hr_employees` WHERE `employment_type` IS NOT NULL AND TRIM(`employment_type`) <> '') t;
UPDATE `hr_employees` e JOIN `hr_lookups` l
  ON l.tenant_id = e.tenant_id AND l.company_id = e.company_id AND l.kind = 'emp_status' AND l.name = TRIM(e.employment_type)
SET e.emp_status_id = l.id;
ALTER TABLE `hr_employees` DROP COLUMN `employment_type`, DROP COLUMN `position`;
