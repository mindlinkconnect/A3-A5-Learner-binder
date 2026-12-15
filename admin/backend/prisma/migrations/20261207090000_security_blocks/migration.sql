-- The Security page: IPs a workspace's apps refuse or never block, and the Composer packages an app's SDK reports.
-- AlterTable
ALTER TABLE `app_health` ADD COLUMN `packages` JSON NULL;

-- CreateTable
CREATE TABLE `blocked_ips` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `ip` VARCHAR(45) NOT NULL,
    `reason` VARCHAR(300) NOT NULL,
    `source` VARCHAR(10) NOT NULL,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expires_at` DATETIME(3) NULL,
    `unblocked_at` DATETIME(3) NULL,

    INDEX `blocked_ips_company_id_ip_idx`(`company_id`, `ip`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `allowed_ips` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `ip` VARCHAR(50) NOT NULL,
    `note` VARCHAR(150) NULL,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `allowed_ips_company_id_ip_key`(`company_id`, `ip`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `blocked_ips` ADD CONSTRAINT `blocked_ips_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `allowed_ips` ADD CONSTRAINT `allowed_ips_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

