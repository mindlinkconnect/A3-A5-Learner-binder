-- AlterTable
ALTER TABLE `hr_job_applications` ADD COLUMN `employee_id` VARCHAR(36) NULL,
    ADD COLUMN `hired_at` DATETIME(3) NULL;

-- CreateIndex
CREATE INDEX `hr_job_applications_employee_id_idx` ON `hr_job_applications`(`employee_id`);

-- AddForeignKey
ALTER TABLE `hr_job_applications` ADD CONSTRAINT `hr_job_applications_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `hr_employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

