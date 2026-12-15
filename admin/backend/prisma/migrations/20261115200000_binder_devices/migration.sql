-- CreateTable
CREATE TABLE `binder_devices` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `name` VARCHAR(100) NOT NULL,
    `platform` VARCHAR(20) NOT NULL,
    `secret_hash` VARCHAR(64) NOT NULL,
    `session_id` VARCHAR(191) NULL,
    `push_token` VARCHAR(200) NULL,
    `last_seen_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `wipe_requested_at` DATETIME(3) NULL,
    `wipe_requested_by_id` VARCHAR(191) NULL,
    `wiped_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_devices_company_id_idx`(`company_id`),
    INDEX `binder_devices_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
