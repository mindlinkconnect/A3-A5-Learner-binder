-- AlterTable
ALTER TABLE `binder_learners` ADD COLUMN `left_on` DATE NULL,
    ADD COLUMN `left_reason` VARCHAR(20) NULL,
    ADD COLUMN `transfer_school` VARCHAR(150) NULL;

-- CreateTable
CREATE TABLE `binder_reports` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `term_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `strengths` TEXT NOT NULL,
    `next_steps` TEXT NOT NULL,
    `built_from` JSON NOT NULL,
    `fingerprint` VARCHAR(64) NULL,
    `finalized_at` DATETIME(3) NULL,
    `finalized_by_id` VARCHAR(191) NULL,
    `shared_at` DATETIME(3) NULL,
    `shared_by_id` VARCHAR(191) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_reports_class_id_term_id_idx`(`class_id`, `term_id`),
    UNIQUE INDEX `binder_reports_learner_id_term_id_key`(`learner_id`, `term_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_showcase_picks` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `term_id` VARCHAR(191) NOT NULL,
    `evidence_id` VARCHAR(191) NOT NULL,
    `reflection` VARCHAR(500) NULL,
    `reflection_evidence_id` VARCHAR(191) NULL,
    `chosen_with_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `binder_showcase_picks_learner_id_term_id_key`(`learner_id`, `term_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_class_moves` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `to_class_id` VARCHAR(191) NULL,
    `starts_on` DATE NOT NULL,
    `applied_at` DATETIME(3) NULL,
    `note` VARCHAR(200) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_class_moves_applied_at_starts_on_idx`(`applied_at`, `starts_on`),
    INDEX `binder_class_moves_learner_id_idx`(`learner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
