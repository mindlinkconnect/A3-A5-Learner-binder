-- CreateTable
CREATE TABLE `ai_worker_runs` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `app` VARCHAR(20) NOT NULL,
    `job` VARCHAR(40) NOT NULL,
    `trigger` VARCHAR(10) NOT NULL,
    `status` VARCHAR(10) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `summary` TEXT NOT NULL,
    `findings` JSON NULL,
    `drafts` JSON NULL,
    `ai_used` BOOLEAN NOT NULL DEFAULT false,
    `notified` INTEGER NOT NULL DEFAULT 0,
    `error` VARCHAR(500) NULL,
    `run_as` VARCHAR(36) NULL,
    `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `finished_at` DATETIME(3) NULL,

    INDEX `ai_worker_runs_company_id_app_job_started_at_idx`(`company_id`, `app`, `job`, `started_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
