-- CreateTable
CREATE TABLE `binder_kid_sessions` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `token_hash` VARCHAR(64) NOT NULL,
    `pin_hash` VARCHAR(100) NOT NULL,
    `pin_tries` INTEGER NOT NULL DEFAULT 0,
    `locked_until` DATETIME(3) NULL,
    `opened_by_id` VARCHAR(191) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `ended_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `binder_kid_sessions_token_hash_key`(`token_hash`),
    INDEX `binder_kid_sessions_company_id_class_id_idx`(`company_id`, `class_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_checkins` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NULL,
    `kid_session_id` VARCHAR(191) NULL,
    `mood` VARCHAR(20) NOT NULL,
    `learning` VARCHAR(20) NULL,
    `wants_talk` BOOLEAN NOT NULL DEFAULT false,
    `handled_by_id` VARCHAR(191) NULL,
    `handled_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_checkins_learner_id_created_at_idx`(`learner_id`, `created_at`),
    INDEX `binder_checkins_company_id_wants_talk_handled_at_idx`(`company_id`, `wants_talk`, `handled_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_goals` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `week_of` DATE NOT NULL,
    `goal` VARCHAR(200) NOT NULL,
    `set_by_id` VARCHAR(191) NOT NULL,
    `feeling` VARCHAR(20) NULL,
    `next_step` VARCHAR(30) NULL,
    `rated_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `binder_goals_learner_id_week_of_key`(`learner_id`, `week_of`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_peer_feedback` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `from_learner_id` VARCHAR(191) NOT NULL,
    `week_of` DATE NOT NULL,
    `group_feeling` VARCHAR(20) NOT NULL,
    `star_to_id` VARCHAR(191) NULL,
    `star_reason` VARCHAR(30) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_peer_feedback_class_id_week_of_idx`(`class_id`, `week_of`),
    INDEX `binder_peer_feedback_star_to_id_idx`(`star_to_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `binder_checkins` ADD CONSTRAINT `binder_checkins_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_goals` ADD CONSTRAINT `binder_goals_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_peer_feedback` ADD CONSTRAINT `binder_peer_feedback_from_learner_id_fkey` FOREIGN KEY (`from_learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
