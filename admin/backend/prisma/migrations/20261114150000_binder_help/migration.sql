-- CreateTable
CREATE TABLE `binder_problem_reports` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `screen` VARCHAR(100) NOT NULL,
    `what` TEXT NOT NULL,
    `app_version` VARCHAR(40) NULL,
    `browser` VARCHAR(300) NULL,
    `page` VARCHAR(200) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'open',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_problem_reports_company_id_status_idx`(`company_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
