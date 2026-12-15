-- AlterTable
ALTER TABLE `binder_learners` ADD COLUMN `enrolled_on` DATE NULL;

-- AlterTable
ALTER TABLE `security_logins` ADD COLUMN `stepped_up_at` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `binder_staff_roles` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `role` VARCHAR(30) NOT NULL,
    `granted_by_id` VARCHAR(191) NOT NULL,
    `ends_on` DATE NULL,
    `revoked_at` DATETIME(3) NULL,
    `revoked_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_staff_roles_company_id_role_idx`(`company_id`, `role`),
    INDEX `binder_staff_roles_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_concerns` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(20) NOT NULL,
    `in_danger` BOOLEAN NOT NULL DEFAULT false,
    `what` TEXT NOT NULL,
    `child_words` TEXT NULL,
    `happened_at` DATETIME(3) NOT NULL,
    `place` VARCHAR(60) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_concerns_learner_id_idx`(`learner_id`),
    UNIQUE INDEX `binder_concerns_company_id_reference_key`(`company_id`, `reference`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_concern_additions` (
    `id` VARCHAR(191) NOT NULL,
    `concern_id` VARCHAR(191) NOT NULL,
    `text` TEXT NOT NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_concern_additions_concern_id_idx`(`concern_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_concern_receipts` (
    `id` VARCHAR(191) NOT NULL,
    `concern_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `as_role` VARCHAR(30) NOT NULL,
    `seen_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_concern_receipts_user_id_seen_at_idx`(`user_id`, `seen_at`),
    UNIQUE INDEX `binder_concern_receipts_concern_id_user_id_key`(`concern_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_records` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(20) NOT NULL,
    `type` VARCHAR(20) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'open',
    `risk` VARCHAR(10) NOT NULL DEFAULT 'low',
    `owner_id` VARCHAR(191) NOT NULL,
    `review_on` DATE NULL,
    `assessment` TEXT NOT NULL,
    `protective_factors` TEXT NULL,
    `support_plan` TEXT NULL,
    `concern_id` VARCHAR(191) NULL,
    `flag_id` VARCHAR(191) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `closed_at` DATETIME(3) NULL,

    INDEX `binder_records_learner_id_idx`(`learner_id`),
    INDEX `binder_records_company_id_status_idx`(`company_id`, `status`),
    UNIQUE INDEX `binder_records_company_id_reference_key`(`company_id`, `reference`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_record_actions` (
    `id` VARCHAR(191) NOT NULL,
    `record_id` VARCHAR(191) NOT NULL,
    `text` VARCHAR(300) NOT NULL,
    `owner_id` VARCHAR(191) NULL,
    `due_on` DATE NULL,
    `done_at` DATETIME(3) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_record_actions_record_id_idx`(`record_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_shares` (
    `id` VARCHAR(191) NOT NULL,
    `record_id` VARCHAR(191) NOT NULL,
    `step` VARCHAR(20) NOT NULL,
    `basis` VARCHAR(20) NOT NULL,
    `parent_concern` BOOLEAN NOT NULL DEFAULT false,
    `include_env` BOOLEAN NOT NULL DEFAULT false,
    `reason` TEXT NOT NULL,
    `authorized_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `binder_shares_record_id_step_key`(`record_id`, `step`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_flags` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(20) NOT NULL,
    `source` VARCHAR(20) NOT NULL,
    `source_id` VARCHAR(191) NULL,
    `raised_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `ack_due_at` DATETIME(3) NOT NULL,
    `escalated_at` DATETIME(3) NULL,
    `acknowledged_by_id` VARCHAR(191) NULL,
    `acknowledged_at` DATETIME(3) NULL,
    `checklist` JSON NULL,
    `note` TEXT NULL,
    `closed_at` DATETIME(3) NULL,
    `closed_by_id` VARCHAR(191) NULL,

    INDEX `binder_flags_company_id_closed_at_idx`(`company_id`, `closed_at`),
    UNIQUE INDEX `binder_flags_company_id_reference_key`(`company_id`, `reference`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_strategies` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `items` JSON NOT NULL,
    `note` VARCHAR(500) NULL,
    `sent_by_id` VARCHAR(191) NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_strategies_learner_id_active_idx`(`learner_id`, `active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_checkin_plans` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `frequency` VARCHAR(20) NOT NULL,
    `weekday` INTEGER NULL,
    `time` VARCHAR(5) NOT NULL,
    `starts_on` DATE NOT NULL,
    `ends_on` DATE NOT NULL,
    `format` VARCHAR(30) NOT NULL,
    `tell_teacher` BOOLEAN NOT NULL DEFAULT true,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `ended_at` DATETIME(3) NULL,

    INDEX `binder_checkin_plans_learner_id_idx`(`learner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_guidance_messages` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `body` VARCHAR(2000) NOT NULL,
    `read_by` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_guidance_messages_learner_id_created_at_idx`(`learner_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_home_context` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `data` TEXT NOT NULL,
    `updated_by_id` VARCHAR(191) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `binder_home_context_learner_id_key`(`learner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_break_glass` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `flag_id` VARCHAR(191) NULL,
    `reason` TEXT NOT NULL,
    `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `ends_at` DATETIME(3) NOT NULL,
    `reviewed_by_id` VARCHAR(191) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `review_note` VARCHAR(1000) NULL,

    INDEX `binder_break_glass_company_id_reviewed_at_idx`(`company_id`, `reviewed_at`),
    INDEX `binder_break_glass_user_id_ends_at_idx`(`user_id`, `ends_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_profiles` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `personality` VARCHAR(60) NOT NULL,
    `secondary` VARCHAR(60) NULL,
    `safeguarding` VARCHAR(60) NULL,
    `environment` JSON NULL,
    `assigned_by_id` VARCHAR(191) NOT NULL,
    `cosigned_by_id` VARCHAR(191) NULL,
    `cosigned_at` DATETIME(3) NULL,
    `next_review_on` DATE NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_profiles_learner_id_created_at_idx`(`learner_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_review_meetings` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `held_on` DATE NOT NULL,
    `attendees` JSON NOT NULL,
    `notes` TEXT NOT NULL,
    `decisions` JSON NULL,
    `actions` JSON NULL,
    `ai_model` VARCHAR(200) NULL,
    `approved_by_id` VARCHAR(191) NULL,
    `approved_at` DATETIME(3) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_review_meetings_learner_id_idx`(`learner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `binder_concerns` ADD CONSTRAINT `binder_concerns_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_concern_additions` ADD CONSTRAINT `binder_concern_additions_concern_id_fkey` FOREIGN KEY (`concern_id`) REFERENCES `binder_concerns`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_concern_receipts` ADD CONSTRAINT `binder_concern_receipts_concern_id_fkey` FOREIGN KEY (`concern_id`) REFERENCES `binder_concerns`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_records` ADD CONSTRAINT `binder_records_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_record_actions` ADD CONSTRAINT `binder_record_actions_record_id_fkey` FOREIGN KEY (`record_id`) REFERENCES `binder_records`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_shares` ADD CONSTRAINT `binder_shares_record_id_fkey` FOREIGN KEY (`record_id`) REFERENCES `binder_records`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_flags` ADD CONSTRAINT `binder_flags_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_strategies` ADD CONSTRAINT `binder_strategies_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_checkin_plans` ADD CONSTRAINT `binder_checkin_plans_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_guidance_messages` ADD CONSTRAINT `binder_guidance_messages_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_home_context` ADD CONSTRAINT `binder_home_context_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_profiles` ADD CONSTRAINT `binder_profiles_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_review_meetings` ADD CONSTRAINT `binder_review_meetings_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
