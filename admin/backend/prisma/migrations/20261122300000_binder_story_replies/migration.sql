-- CreateTable
CREATE TABLE `binder_story_replies` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `evidence_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `body` VARCHAR(1000) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_story_replies_evidence_id_created_at_idx`(`evidence_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `binder_story_replies` ADD CONSTRAINT `binder_story_replies_evidence_id_fkey` FOREIGN KEY (`evidence_id`) REFERENCES `binder_evidence`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
