-- AlterTable: a staff member's request about their own data has no learner (#42)
ALTER TABLE `binder_data_requests` MODIFY `learner_id` VARCHAR(191) NULL,
    ADD COLUMN `subject` VARCHAR(10) NOT NULL DEFAULT 'learner';
