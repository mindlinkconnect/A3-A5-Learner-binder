-- AlterTable: platform-wide two-step sign-in settings (Settings > Auth Policy)
ALTER TABLE `auth_policies` ADD COLUMN `allow_totp` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `allow_email_2fa` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `allow_email_fallback` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `backup_code_count` INTEGER NOT NULL DEFAULT 10,
    ADD COLUMN `require_2fa_min_rank` INTEGER NULL;
