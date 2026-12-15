-- CreateTable
CREATE TABLE `therapy_reports` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `report_type` VARCHAR(20) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `period_start` DATE NOT NULL,
    `period_end` DATE NOT NULL,
    `goal_ids` JSON NOT NULL,
    `sections` JSON NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'draft',
    `ai_draft_id` VARCHAR(191) NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `finalized_at` DATETIME(3) NULL,
    `document_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `therapy_reports_company_id_student_id_idx`(`company_id`, `student_id`),
    INDEX `therapy_reports_author_id_status_idx`(`author_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_report_samples` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `report_type` VARCHAR(20) NULL,
    `text` TEXT NOT NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `therapy_report_samples_company_id_idx`(`company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `therapy_reports` ADD CONSTRAINT `therapy_reports_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

