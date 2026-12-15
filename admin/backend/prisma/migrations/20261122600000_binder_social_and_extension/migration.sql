-- AlterTable: how a Casa child worked in a work cycle (#29)
ALTER TABLE `binder_work_cycles` ADD COLUMN `social` VARCHAR(20) NULL;

-- AlterTable: which learners get a lesson's extension (#87)
ALTER TABLE `binder_lessons` ADD COLUMN `extension_learners` JSON NULL;
