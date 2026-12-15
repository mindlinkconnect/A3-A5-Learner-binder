-- Teams (branches) are company-wide like departments and locations: no app (group) link; codes unique per company.
-- DropForeignKey
ALTER TABLE `branches` DROP FOREIGN KEY `branches_group_id_fkey`;

-- DropIndex
DROP INDEX `branches_group_id_code_key` ON `branches`;

-- AlterTable
ALTER TABLE `branches` DROP COLUMN `group_id`;

-- CreateIndex
CREATE UNIQUE INDEX `branches_company_id_code_key` ON `branches`(`company_id`, `code`);

