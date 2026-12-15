-- AlterTable
ALTER TABLE `binder_evidence` ADD COLUMN `shared_at` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `binder_guardians` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `name` VARCHAR(150) NOT NULL,
    `relationship` VARCHAR(20) NOT NULL,
    `email` VARCHAR(200) NULL,
    `phone` VARCHAR(40) NULL,
    `access` VARCHAR(10) NOT NULL DEFAULT 'full',
    `can_pick_up` BOOLEAN NOT NULL DEFAULT true,
    `language` VARCHAR(5) NOT NULL DEFAULT 'en',
    `paused_at` DATETIME(3) NULL,
    `paused_by_id` VARCHAR(191) NULL,
    `pause_reason` TEXT NULL,
    `pause_review_on` DATE NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_guardians_user_id_idx`(`user_id`),
    INDEX `binder_guardians_company_id_idx`(`company_id`),
    UNIQUE INDEX `binder_guardians_learner_id_user_id_key`(`learner_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_guardian_invites` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `guardian_id` VARCHAR(191) NOT NULL,
    `code_hash` VARCHAR(64) NOT NULL,
    `email` VARCHAR(200) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `invited_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `binder_guardian_invites_code_hash_key`(`code_hash`),
    INDEX `binder_guardian_invites_guardian_id_idx`(`guardian_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_data_requests` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `requested_by` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `details` TEXT NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'received',
    `identity_at` DATETIME(3) NULL,
    `due_on` DATE NOT NULL,
    `messages` JSON NOT NULL,
    `handled_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_data_requests_company_id_status_idx`(`company_id`, `status`),
    INDEX `binder_data_requests_requested_by_idx`(`requested_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_conference_slots` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `teacher_id` VARCHAR(191) NOT NULL,
    `starts_at` DATETIME(3) NOT NULL,
    `minutes` INTEGER NOT NULL DEFAULT 15,
    `room` VARCHAR(60) NULL,
    `learner_id` VARCHAR(191) NULL,
    `guardian_user` VARCHAR(191) NULL,
    `mode` VARCHAR(20) NULL,
    `topic` VARCHAR(300) NULL,
    `language` VARCHAR(5) NULL,
    `booked_at` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_conference_slots_class_id_starts_at_idx`(`class_id`, `starts_at`),
    UNIQUE INDEX `binder_conference_slots_teacher_id_starts_at_key`(`teacher_id`, `starts_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `binder_guardians` ADD CONSTRAINT `binder_guardians_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_guardian_invites` ADD CONSTRAINT `binder_guardian_invites_guardian_id_fkey` FOREIGN KEY (`guardian_id`) REFERENCES `binder_guardians`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_data_requests` ADD CONSTRAINT `binder_data_requests_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
