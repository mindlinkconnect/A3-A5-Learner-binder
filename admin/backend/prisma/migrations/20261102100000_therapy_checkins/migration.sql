-- CreateTable
CREATE TABLE `therapy_checkins` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `mood` INTEGER NOT NULL,
    `causes` JSON NOT NULL,
    `note` VARCHAR(1000) NULL,
    `flagged` BOOLEAN NOT NULL DEFAULT false,
    `seen_by_id` VARCHAR(191) NULL,
    `seen_at` DATETIME(3) NULL,
    `counselor_note` VARCHAR(1000) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `therapy_checkins_company_id_flagged_seen_at_idx`(`company_id`, `flagged`, `seen_at`),
    INDEX `therapy_checkins_student_id_created_at_idx`(`student_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `therapy_checkins` ADD CONSTRAINT `therapy_checkins_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
