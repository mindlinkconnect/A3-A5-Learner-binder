-- CreateTable
CREATE TABLE `binder_consents` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `type` VARCHAR(20) NOT NULL,
    `version` VARCHAR(20) NOT NULL DEFAULT '1',
    `status` VARCHAR(20) NOT NULL DEFAULT 'sent',
    `sent_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reminders` INTEGER NOT NULL DEFAULT 0,
    `last_reminded_at` DATETIME(3) NULL,
    `signed_at` DATETIME(3) NULL,
    `signed_by_name` VARCHAR(150) NULL,
    `signed_by_user_id` VARCHAR(191) NULL,
    `signed_via` VARCHAR(20) NULL,
    `fingerprint` VARCHAR(64) NULL,
    `withdrawn_at` DATETIME(3) NULL,
    `withdrawn_by_id` VARCHAR(191) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_consents_learner_id_type_created_at_idx`(`learner_id`, `type`, `created_at`),
    INDEX `binder_consents_company_id_type_idx`(`company_id`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_screening_groups` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `scheduled_at` DATETIME(3) NOT NULL,
    `room` VARCHAR(60) NULL,
    `mode` VARCHAR(20) NOT NULL DEFAULT 'read_aloud',
    `kind` VARCHAR(20) NOT NULL DEFAULT 'baseline',
    `status` VARCHAR(20) NOT NULL DEFAULT 'scheduled',
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_screening_groups_company_id_scheduled_at_idx`(`company_id`, `scheduled_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_screening_members` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `removed_at` DATETIME(3) NULL,

    INDEX `binder_screening_members_learner_id_idx`(`learner_id`),
    UNIQUE INDEX `binder_screening_members_group_id_learner_id_key`(`group_id`, `learner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_mlcat_results` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `client_id` VARCHAR(191) NOT NULL,
    `external_id` VARCHAR(100) NOT NULL,
    `screened_on` DATE NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `domains` TEXT NOT NULL,
    `safety_flag` BOOLEAN NOT NULL DEFAULT false,
    `psychologist_reviewed` BOOLEAN NOT NULL DEFAULT false,
    `reviewed_by_id` VARCHAR(191) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `received_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_mlcat_results_learner_id_screened_on_idx`(`learner_id`, `screened_on`),
    UNIQUE INDEX `binder_mlcat_results_company_id_external_id_key`(`company_id`, `external_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_mlcat_clients` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `key_id` VARCHAR(40) NOT NULL,
    `secret` TEXT NOT NULL,
    `allowed_ips` VARCHAR(500) NULL,
    `last_used_at` DATETIME(3) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `revoked_at` DATETIME(3) NULL,

    UNIQUE INDEX `binder_mlcat_clients_key_id_key`(`key_id`),
    INDEX `binder_mlcat_clients_company_id_idx`(`company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_referrals` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `stage` VARCHAR(30) NOT NULL DEFAULT 'teacher_concern',
    `stage_since` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `history` JSON NOT NULL,
    `concern_id` VARCHAR(191) NULL,
    `opened_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `closed_at` DATETIME(3) NULL,

    INDEX `binder_referrals_company_id_stage_idx`(`company_id`, `stage`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `binder_consents` ADD CONSTRAINT `binder_consents_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_screening_members` ADD CONSTRAINT `binder_screening_members_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `binder_screening_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_mlcat_results` ADD CONSTRAINT `binder_mlcat_results_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_referrals` ADD CONSTRAINT `binder_referrals_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
