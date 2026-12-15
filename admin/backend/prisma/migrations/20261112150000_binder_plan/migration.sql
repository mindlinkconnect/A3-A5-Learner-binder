-- CreateTable
CREATE TABLE `binder_plans` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `starts_on` DATE NOT NULL,
    `ends_on` DATE NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_plans_learner_id_idx`(`learner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_plan_goals` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `plan_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `strand` VARCHAR(100) NULL,
    `baseline` DECIMAL(5, 2) NULL,
    `target` DECIMAL(5, 2) NOT NULL,
    `mastery_consecutive` INTEGER NOT NULL DEFAULT 3,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `sort` INTEGER NOT NULL DEFAULT 0,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_plan_goals_plan_id_idx`(`plan_id`),
    INDEX `binder_plan_goals_learner_id_status_idx`(`learner_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_plan_checks` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `goal_id` VARCHAR(191) NOT NULL,
    `checked_on` DATE NOT NULL,
    `value` DECIMAL(5, 2) NOT NULL,
    `note` VARCHAR(500) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_plan_checks_goal_id_checked_on_idx`(`goal_id`, `checked_on`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `binder_plans` ADD CONSTRAINT `binder_plans_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_plan_goals` ADD CONSTRAINT `binder_plan_goals_plan_id_fkey` FOREIGN KEY (`plan_id`) REFERENCES `binder_plans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_plan_checks` ADD CONSTRAINT `binder_plan_checks_goal_id_fkey` FOREIGN KEY (`goal_id`) REFERENCES `binder_plan_goals`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
