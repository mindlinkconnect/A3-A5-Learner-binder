-- Therapy batch 2 (docs/therapy/README.md §7): per-company AI settings, and every AI output kept as a reviewable draft.

-- CreateTable
CREATE TABLE `therapy_settings` (
    `company_id` VARCHAR(191) NOT NULL,
    `ai_enabled` BOOLEAN NOT NULL DEFAULT false,
    `ai_combo_id` VARCHAR(191) NULL,
    `ai_note_format` VARCHAR(20) NOT NULL DEFAULT 'soap',
    `updated_by_id` VARCHAR(191) NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`company_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_ai_drafts` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `session_id` VARCHAR(191) NULL,
    `kind` VARCHAR(30) NOT NULL,
    `input` MEDIUMTEXT NULL,
    `source_ids` JSON NOT NULL,
    `output` JSON NOT NULL,
    `model` VARCHAR(200) NOT NULL,
    `prompt_version` VARCHAR(40) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `feedback` VARCHAR(20) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `reviewed_by_id` VARCHAR(191) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `therapy_ai_drafts_company_id_student_id_idx`(`company_id`, `student_id`),
    INDEX `therapy_ai_drafts_session_id_kind_idx`(`session_id`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `therapy_settings` ADD CONSTRAINT `therapy_settings_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_ai_drafts` ADD CONSTRAINT `therapy_ai_drafts_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_ai_drafts` ADD CONSTRAINT `therapy_ai_drafts_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `therapy_sessions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
