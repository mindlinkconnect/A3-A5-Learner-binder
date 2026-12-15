-- Country-neutral payroll: SSS / PhilHealth / Pag-IBIG become rows of hr_contributions (with brackets), employee
-- government numbers move to hr_employees.gov_ids, payslip contribution and loan columns become totals (each
-- contribution in breakdown.contributions). Existing companies keep exactly the amounts they had (country = PH).
-- Also: installments and pausing for adjustments, pausing for loans.

-- CreateTable
CREATE TABLE `hr_contributions` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `code` VARCHAR(20) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `basis` VARCHAR(10) NOT NULL DEFAULT 'rate',
    `pre_tax` BOOLEAN NOT NULL DEFAULT true,
    `only_with_id` BOOLEAN NOT NULL DEFAULT false,
    `sort` INTEGER NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `hr_contributions_tenant_id_company_id_code_key`(`tenant_id`, `company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hr_contribution_brackets` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `contribution_id` VARCHAR(36) NOT NULL,
    `salary_from` DECIMAL(18, 2) NOT NULL,
    `ee_fixed` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `ee_rate` DECIMAL(7, 4) NOT NULL DEFAULT 0,
    `er_fixed` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `er_rate` DECIMAL(7, 4) NOT NULL DEFAULT 0,

    INDEX `hr_contribution_brackets_contribution_id_salary_from_idx`(`contribution_id`, `salary_from`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `hr_contribution_brackets` ADD CONSTRAINT `hr_contribution_brackets_contribution_id_fkey` FOREIGN KEY (`contribution_id`) REFERENCES `hr_contributions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: every company with payroll settings had the Philippine setup. Its three contributions, from its own values.
INSERT INTO `hr_contributions` (`id`, `tenant_id`, `company_id`, `code`, `name`, `basis`, `pre_tax`, `sort`)
SELECT UUID(), s.`tenant_id`, s.`company_id`, c.`code`, c.`name`, 'rate', true, c.`sort`
FROM `hr_payroll_settings` s
CROSS JOIN (SELECT 'sss' AS `code`, 'SSS' AS `name`, 1 AS `sort` UNION ALL SELECT 'philhealth', 'PhilHealth', 2 UNION ALL SELECT 'pagibig', 'Pag-IBIG', 3) c;

-- SSS: the old schedule's rows; each share is fixed: regular + provident fund, and the employer's EC.
INSERT INTO `hr_contribution_brackets` (`id`, `tenant_id`, `company_id`, `contribution_id`, `salary_from`, `ee_fixed`, `er_fixed`)
SELECT UUID(), b.`tenant_id`, b.`company_id`, c.`id`, b.`salary_from`, b.`ee_share` + b.`mpf_ee`, b.`er_share` + b.`mpf_er` + b.`ec`
FROM `hr_sss_brackets` b
JOIN `hr_contributions` c ON c.`tenant_id` = b.`tenant_id` AND c.`company_id` = b.`company_id` AND c.`code` = 'sss';

-- PhilHealth: rate% of the base held between floor and ceiling, split by the employee / employer percentages:
-- the floor's amount below it, rate on the base between, the ceiling's amount above it.
INSERT INTO `hr_contribution_brackets` (`id`, `tenant_id`, `company_id`, `contribution_id`, `salary_from`, `ee_fixed`, `ee_rate`, `er_fixed`, `er_rate`)
SELECT UUID(), s.`tenant_id`, s.`company_id`, c.`id`, x.`salary_from`,
    ROUND(x.`at` * s.`philhealth_rate` * s.`philhealth_ee_pct` / 10000, 2), x.`open` * s.`philhealth_rate` * s.`philhealth_ee_pct` / 10000,
    ROUND(x.`at` * s.`philhealth_rate` * s.`philhealth_er_pct` / 10000, 2), x.`open` * s.`philhealth_rate` * s.`philhealth_er_pct` / 10000
FROM `hr_payroll_settings` s
JOIN `hr_contributions` c ON c.`tenant_id` = s.`tenant_id` AND c.`company_id` = s.`company_id` AND c.`code` = 'philhealth'
JOIN (
    SELECT `id` AS `settings_id`, 0 AS `salary_from`, `philhealth_floor` AS `at`, 0 AS `open` FROM `hr_payroll_settings`
    UNION ALL SELECT `id`, `philhealth_floor`, `philhealth_floor`, 1 FROM `hr_payroll_settings`
    UNION ALL SELECT `id`, `philhealth_ceiling`, `philhealth_ceiling`, 0 FROM `hr_payroll_settings`
) x ON x.`settings_id` = s.`id`;

-- Pag-IBIG: the fixed monthly shares.
INSERT INTO `hr_contribution_brackets` (`id`, `tenant_id`, `company_id`, `contribution_id`, `salary_from`, `ee_fixed`, `er_fixed`)
SELECT UUID(), s.`tenant_id`, s.`company_id`, c.`id`, 0, s.`pagibig_ee`, s.`pagibig_er`
FROM `hr_payroll_settings` s
JOIN `hr_contributions` c ON c.`tenant_id` = s.`tenant_id` AND c.`company_id` = s.`company_id` AND c.`code` = 'pagibig';

-- AlterTable
ALTER TABLE `hr_payroll_settings` ADD COLUMN `country` VARCHAR(2) NOT NULL DEFAULT '';
UPDATE `hr_payroll_settings` SET `country` = 'PH';
ALTER TABLE `hr_payroll_settings` DROP COLUMN `pagibig_ee`,
    DROP COLUMN `pagibig_er`,
    DROP COLUMN `philhealth_ceiling`,
    DROP COLUMN `philhealth_ee_pct`,
    DROP COLUMN `philhealth_er_pct`,
    DROP COLUMN `philhealth_floor`,
    DROP COLUMN `philhealth_rate`;

-- DropTable
DROP TABLE `hr_sss_brackets`;

-- Contribution schedule: one row per contribution instead of a column each.
ALTER TABLE `hr_govt_schedules` ADD COLUMN `contribution_id` VARCHAR(36) NULL,
    ADD COLUMN `period` VARCHAR(10) NOT NULL DEFAULT 'both';
INSERT INTO `hr_govt_schedules` (`id`, `tenant_id`, `company_id`, `location_id`, `department_id`, `emp_status_id`, `contribution_id`, `period`)
SELECT UUID(), g.`tenant_id`, g.`company_id`, g.`location_id`, g.`department_id`, g.`emp_status_id`, c.`id`,
    CASE c.`code` WHEN 'sss' THEN g.`sss_period` WHEN 'philhealth' THEN g.`philhealth_period` ELSE g.`pagibig_period` END
FROM `hr_govt_schedules` g
JOIN `hr_contributions` c ON c.`tenant_id` = g.`tenant_id` AND c.`company_id` = g.`company_id`
WHERE g.`contribution_id` IS NULL;
DELETE FROM `hr_govt_schedules` WHERE `contribution_id` IS NULL;
ALTER TABLE `hr_govt_schedules` DROP COLUMN `pagibig_period`,
    DROP COLUMN `philhealth_period`,
    DROP COLUMN `sss_period`,
    MODIFY `contribution_id` VARCHAR(36) NOT NULL;

-- Employee government numbers, keyed by contribution code.
ALTER TABLE `hr_employees` ADD COLUMN `gov_ids` JSON NULL;
UPDATE `hr_employees` SET `gov_ids` = JSON_OBJECT('sss', `sss_no`, 'philhealth', `philhealth_no`, 'pagibig', `pagibig_no`)
WHERE `sss_no` IS NOT NULL OR `philhealth_no` IS NOT NULL OR `pagibig_no` IS NOT NULL;
ALTER TABLE `hr_employees` DROP COLUMN `pagibig_no`,
    DROP COLUMN `philhealth_no`,
    DROP COLUMN `sss_no`;

-- Payslips: totals plus each contribution in the breakdown (loans there already carry their system code).
ALTER TABLE `hr_payroll_items` ADD COLUMN `contributions_ee` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `contributions_er` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `loans` DECIMAL(18, 2) NOT NULL DEFAULT 0;
UPDATE `hr_payroll_items` SET
    `contributions_ee` = `sss_ee` + `philhealth_ee` + `pagibig_ee`,
    `contributions_er` = `sss_er` + `sss_ec` + `philhealth_er` + `pagibig_er`,
    `loans` = `sss_loan` + `pagibig_loan` + `other_loans`,
    `breakdown` = JSON_SET(COALESCE(`breakdown`, JSON_OBJECT()), '$.contributions', JSON_ARRAY(
        JSON_OBJECT('code', 'sss', 'name', 'SSS', 'base', `gov_base`, 'ee', `sss_ee`, 'er', `sss_er` + `sss_ec`, 'pre_tax', 1),
        JSON_OBJECT('code', 'philhealth', 'name', 'PhilHealth', 'base', `gov_base`, 'ee', `philhealth_ee`, 'er', `philhealth_er`, 'pre_tax', 1),
        JSON_OBJECT('code', 'pagibig', 'name', 'Pag-IBIG', 'base', `gov_base`, 'ee', `pagibig_ee`, 'er', `pagibig_er`, 'pre_tax', 1)))
WHERE `sss_ee` + `sss_er` + `sss_ec` + `philhealth_ee` + `philhealth_er` + `pagibig_ee` + `pagibig_er` > 0;
ALTER TABLE `hr_payroll_items` DROP COLUMN `other_loans`,
    DROP COLUMN `pagibig_ee`,
    DROP COLUMN `pagibig_er`,
    DROP COLUMN `pagibig_loan`,
    DROP COLUMN `philhealth_ee`,
    DROP COLUMN `philhealth_er`,
    DROP COLUMN `sss_ec`,
    DROP COLUMN `sss_ee`,
    DROP COLUMN `sss_er`,
    DROP COLUMN `sss_loan`;

-- AlterTable
ALTER TABLE `hr_loans` ADD COLUMN `paused_from` DATE NULL,
    ADD COLUMN `resume_date` DATE NULL;

-- AlterTable
ALTER TABLE `hr_pay_adjustments` ADD COLUMN `amount_paid` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `paused_from` DATE NULL,
    ADD COLUMN `payments` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `period` VARCHAR(10) NULL,
    ADD COLUMN `resume_date` DATE NULL;
