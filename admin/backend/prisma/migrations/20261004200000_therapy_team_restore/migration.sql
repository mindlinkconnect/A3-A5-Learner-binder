-- Restores the therapy batch-4 tables (as in 20261004190000_therapy_team) that migration 20261004124413_init dropped:
-- care-team chat and read markers, team goals and updates, meetings, and therapy_ai_drafts.meeting_id.

-- AlterTable
ALTER TABLE `therapy_ai_drafts` ADD COLUMN `meeting_id` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `therapy_messages` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `parent_id` VARCHAR(191) NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `body` TEXT NOT NULL,
    `mentions` JSON NULL,
    `edited_at` DATETIME(3) NULL,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `therapy_messages_student_id_created_at_idx`(`student_id`, `created_at`),
    INDEX `therapy_messages_parent_id_idx`(`parent_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_chat_reads` (
    `student_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `read_at` DATETIME(3) NOT NULL,

    INDEX `therapy_chat_reads_user_id_idx`(`user_id`),
    PRIMARY KEY (`student_id`, `user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_team_goals` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `target_date` DATE NULL,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `therapy_team_goals_company_id_student_id_idx`(`company_id`, `student_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_team_goal_updates` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `team_goal_id` VARCHAR(191) NOT NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `progress` VARCHAR(20) NULL,
    `note` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `therapy_team_goal_updates_team_goal_id_created_at_idx`(`team_goal_id`, `created_at`),
    INDEX `therapy_team_goal_updates_student_id_created_at_idx`(`student_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_meetings` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `held_at` DATETIME(3) NOT NULL,
    `attendees` JSON NOT NULL,
    `notes` MEDIUMTEXT NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `therapy_meetings_company_id_student_id_idx`(`company_id`, `student_id`),
    INDEX `therapy_meetings_student_id_held_at_idx`(`student_id`, `held_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `therapy_ai_drafts_meeting_id_kind_idx` ON `therapy_ai_drafts`(`meeting_id`, `kind`);

-- AddForeignKey
ALTER TABLE `therapy_ai_drafts` ADD CONSTRAINT `therapy_ai_drafts_meeting_id_fkey` FOREIGN KEY (`meeting_id`) REFERENCES `therapy_meetings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_messages` ADD CONSTRAINT `therapy_messages_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_messages` ADD CONSTRAINT `therapy_messages_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `therapy_messages`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_chat_reads` ADD CONSTRAINT `therapy_chat_reads_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_team_goals` ADD CONSTRAINT `therapy_team_goals_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_team_goal_updates` ADD CONSTRAINT `therapy_team_goal_updates_team_goal_id_fkey` FOREIGN KEY (`team_goal_id`) REFERENCES `therapy_team_goals`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_meetings` ADD CONSTRAINT `therapy_meetings_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
