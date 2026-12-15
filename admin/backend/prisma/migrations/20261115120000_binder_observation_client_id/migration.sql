-- AlterTable
ALTER TABLE `binder_observations` ADD COLUMN `client_id` VARCHAR(64) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `binder_observations_company_id_client_id_key` ON `binder_observations`(`company_id`, `client_id`);
