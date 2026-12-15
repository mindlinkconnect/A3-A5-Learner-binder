-- AlterTable
ALTER TABLE `therapy_sessions` ADD COLUMN `series_id` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `therapy_session_series` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `provider_id` VARCHAR(191) NOT NULL,
    `service_type` VARCHAR(20) NOT NULL,
    `delivery_mode` VARCHAR(20) NOT NULL DEFAULT 'in_person',
    `location_id` VARCHAR(191) NULL,
    `room` VARCHAR(100) NULL,
    `weekdays` JSON NOT NULL,
    `interval_weeks` INTEGER NOT NULL DEFAULT 1,
    `start_time` VARCHAR(5) NOT NULL,
    `duration_minutes` INTEGER NOT NULL,
    `timezone` VARCHAR(64) NOT NULL,
    `starts_on` DATE NOT NULL,
    `ends_on` DATE NOT NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `therapy_session_series_company_id_student_id_idx`(`company_id`, `student_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_calendar_feeds` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `last_used_at` DATETIME(3) NULL,

    UNIQUE INDEX `therapy_calendar_feeds_token_hash_key`(`token_hash`),
    UNIQUE INDEX `therapy_calendar_feeds_user_id_company_id_key`(`user_id`, `company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `therapy_sessions_provider_id_scheduled_start_idx` ON `therapy_sessions`(`provider_id`, `scheduled_start`);

-- CreateIndex
CREATE INDEX `therapy_sessions_series_id_idx` ON `therapy_sessions`(`series_id`);

-- AddForeignKey
ALTER TABLE `therapy_sessions` ADD CONSTRAINT `therapy_sessions_series_id_fkey` FOREIGN KEY (`series_id`) REFERENCES `therapy_session_series`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_session_series` ADD CONSTRAINT `therapy_session_series_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

