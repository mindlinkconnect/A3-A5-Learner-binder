-- AlterTable
ALTER TABLE `therapy_settings` ADD COLUMN `hidden_tabs` JSON NULL,
    ADD COLUMN `journey_statuses` JSON NULL,
    ADD COLUMN `subject_label` VARCHAR(20) NOT NULL DEFAULT 'student';

-- AlterTable
ALTER TABLE `therapy_students` ADD COLUMN `journey_status` VARCHAR(30) NOT NULL DEFAULT 'active';

-- CreateTable
CREATE TABLE `therapy_student_status_changes` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `from_status` VARCHAR(30) NULL,
    `to_status` VARCHAR(30) NOT NULL,
    `changed_at` DATETIME(3) NOT NULL,
    `changed_by_id` VARCHAR(191) NOT NULL,
    `note` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `therapy_student_status_changes_company_id_changed_at_idx`(`company_id`, `changed_at`),
    INDEX `therapy_student_status_changes_student_id_changed_at_idx`(`student_id`, `changed_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `therapy_student_status_changes` ADD CONSTRAINT `therapy_student_status_changes_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- Existing students start their journey where the column default puts them, on the day they were added.
INSERT INTO `therapy_student_status_changes` (`id`, `company_id`, `student_id`, `from_status`, `to_status`, `changed_at`, `changed_by_id`, `created_at`)
SELECT UUID(), `company_id`, `id`, NULL, `journey_status`, `created_at`, COALESCE(`created_by_id`, ''), NOW(3) FROM `therapy_students`;
