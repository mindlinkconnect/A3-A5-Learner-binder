-- AlterTable
ALTER TABLE `binder_evidence` ADD COLUMN `ask_at_home` VARCHAR(200) NULL,
    ADD COLUMN `from_home` BOOLEAN NOT NULL DEFAULT false;
