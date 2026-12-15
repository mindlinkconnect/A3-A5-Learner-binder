-- AlterTable
ALTER TABLE `binder_observations` ADD COLUMN `class_note_id` VARCHAR(191) NULL,
    ADD COLUMN `criterion` VARCHAR(120) NULL,
    ADD COLUMN `quote` VARCHAR(1000) NULL;

-- CreateTable
CREATE TABLE `binder_class_notes` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `held_on` DATE NOT NULL,
    `body` TEXT NOT NULL,
    `ai_model` VARCHAR(200) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_class_notes_class_id_held_on_idx`(`class_id`, `held_on`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `binder_observations` ADD CONSTRAINT `binder_observations_class_note_id_fkey` FOREIGN KEY (`class_note_id`) REFERENCES `binder_class_notes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
