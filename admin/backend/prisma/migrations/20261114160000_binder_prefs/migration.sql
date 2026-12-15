-- CreateTable
CREATE TABLE `binder_user_prefs` (
    `user_id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `reminder_on` BOOLEAN NOT NULL DEFAULT false,
    `reminder_time` VARCHAR(5) NOT NULL DEFAULT '14:45',
    `tz_offset` INTEGER NOT NULL DEFAULT 480,
    `last_reminded_on` DATE NULL,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_user_prefs_reminder_on_idx`(`reminder_on`),
    PRIMARY KEY (`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
