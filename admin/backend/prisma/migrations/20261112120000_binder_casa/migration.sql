-- CreateTable
CREATE TABLE `binder_work_cycles` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NULL,
    `observed_on` DATE NOT NULL,
    `area` VARCHAR(30) NOT NULL,
    `work` VARCHAR(120) NOT NULL,
    `chosen_freely` BOOLEAN NOT NULL DEFAULT true,
    `concentration` VARCHAR(20) NOT NULL,
    `minutes` INTEGER NULL,
    `repetitions` INTEGER NULL,
    `stage` VARCHAR(20) NOT NULL,
    `next_lesson` VARCHAR(120) NULL,
    `note` VARCHAR(1000) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_work_cycles_learner_id_observed_on_idx`(`learner_id`, `observed_on`),
    INDEX `binder_work_cycles_company_id_observed_on_idx`(`company_id`, `observed_on`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `binder_work_cycles` ADD CONSTRAINT `binder_work_cycles_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
