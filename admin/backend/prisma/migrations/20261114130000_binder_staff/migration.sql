-- AlterTable
ALTER TABLE `binder_staff_roles` ADD COLUMN `reviewed_at` DATETIME(3) NULL,
    ADD COLUMN `reviewed_by_id` VARCHAR(191) NULL,
    ADD COLUMN `starts_on` DATE NULL;

-- CreateTable
CREATE TABLE `binder_staff_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `starts_on` DATE NOT NULL,
    `ends_on` DATE NULL,
    `applied_at` DATETIME(3) NULL,
    `ended_at` DATETIME(3) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_staff_assignments_applied_at_starts_on_idx`(`applied_at`, `starts_on`),
    INDEX `binder_staff_assignments_ended_at_ends_on_idx`(`ended_at`, `ends_on`),
    INDEX `binder_staff_assignments_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_staff_invites` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `email` VARCHAR(200) NOT NULL,
    `kind` VARCHAR(30) NOT NULL,
    `class_id` VARCHAR(191) NULL,
    `starts_on` DATE NOT NULL,
    `ends_on` DATE NULL,
    `code_hash` VARCHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `user_id` VARCHAR(191) NULL,
    `invited_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `binder_staff_invites_code_hash_key`(`code_hash`),
    INDEX `binder_staff_invites_company_id_email_idx`(`company_id`, `email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
