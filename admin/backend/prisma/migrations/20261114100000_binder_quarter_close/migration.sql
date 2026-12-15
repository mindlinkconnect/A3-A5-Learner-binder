-- AlterTable
ALTER TABLE `binder_terms` ADD COLUMN `lock_requested_at` DATETIME(3) NULL,
    ADD COLUMN `lock_requested_by_id` VARCHAR(191) NULL;
