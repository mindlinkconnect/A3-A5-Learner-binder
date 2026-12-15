-- AlterTable
ALTER TABLE `binder_work_cycles` ADD COLUMN `client_id` VARCHAR(64) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `binder_work_cycles_company_id_client_id_key` ON `binder_work_cycles`(`company_id`, `client_id`);
