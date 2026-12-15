-- CreateTable
CREATE TABLE `binder_evidence` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NULL,
    `term_id` VARCHAR(191) NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` VARCHAR(2000) NULL,
    `subject` VARCHAR(100) NULL,
    `criterion` VARCHAR(120) NULL,
    `theme` VARCHAR(100) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `approved_by_id` VARCHAR(191) NULL,
    `approved_at` DATETIME(3) NULL,
    `file_name` VARCHAR(255) NOT NULL,
    `mime_type` VARCHAR(100) NOT NULL,
    `size` INTEGER NOT NULL,
    `sha256` VARCHAR(64) NOT NULL,
    `storage_key` VARCHAR(500) NOT NULL,
    `scan_status` VARCHAR(20) NOT NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `binder_evidence_learner_id_created_at_idx`(`learner_id`, `created_at`),
    INDEX `binder_evidence_company_id_class_id_idx`(`company_id`, `class_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `binder_evidence` ADD CONSTRAINT `binder_evidence_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
