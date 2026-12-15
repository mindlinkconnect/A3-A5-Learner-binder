-- CreateTable
CREATE TABLE `hr_eap_cases` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `employee_id` VARCHAR(36) NOT NULL,
    `category` VARCHAR(30) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'open',
    `sessions_used` INTEGER NOT NULL DEFAULT 0,
    `consent` BOOLEAN NOT NULL DEFAULT false,
    `created_by` VARCHAR(36) NOT NULL,
    `closed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `hr_eap_cases_tenant_id_company_id_status_idx`(`tenant_id`, `company_id`, `status`),
    INDEX `hr_eap_cases_tenant_id_employee_id_idx`(`tenant_id`, `employee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
