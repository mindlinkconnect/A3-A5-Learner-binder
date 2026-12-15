-- Sessions: a sign-in row is now the session the token points at
ALTER TABLE `security_logins` ADD COLUMN `user_agent` VARCHAR(255) NULL,
    ADD COLUMN `last_seen_at` DATETIME(3) NULL,
    ADD COLUMN `expires_at` DATETIME(3) NULL,
    ADD COLUMN `revoked_at` DATETIME(3) NULL;

-- CreateIndex
CREATE INDEX `security_logins_user_id_revoked_at_idx` ON `security_logins`(`user_id`, `revoked_at`);

-- CreateTable
CREATE TABLE `two_fa_backup_codes` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `code_hash` VARCHAR(64) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `two_fa_backup_codes_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `two_fa_backup_codes` ADD CONSTRAINT `two_fa_backup_codes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
