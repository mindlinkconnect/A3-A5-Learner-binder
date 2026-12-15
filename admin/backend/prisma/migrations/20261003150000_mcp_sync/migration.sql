-- Features synced from mcp/: permission groups, invite roles, member teams, incident email throttling.

-- CreateTable
CREATE TABLE `security_permission_groups` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `company_id` VARCHAR(191) NULL,
    INDEX `security_permission_groups_company_id_idx`(`company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Every permission needs a group: existing ones go in "Admin", the group prisma/seed.ts uses.
INSERT INTO `security_permission_groups` (`id`, `name`, `company_id`) VALUES (UUID(), 'Admin', NULL);
ALTER TABLE `security_permissions` ADD COLUMN `permission_group_id` VARCHAR(191) NULL;
UPDATE `security_permissions` SET `permission_group_id` = (SELECT `id` FROM `security_permission_groups` WHERE `name` = 'Admin' AND `company_id` IS NULL LIMIT 1);
ALTER TABLE `security_permissions` MODIFY `permission_group_id` VARCHAR(191) NOT NULL;

-- AlterTable
ALTER TABLE `app_incidents` ADD COLUMN `emailed_at` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `company_invites` ADD COLUMN `branch_ids` JSON NULL;

-- AlterTable
ALTER TABLE `security_permission_roles` ADD COLUMN `invite_role_id` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `security_roles` ADD COLUMN `permission_group_id` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `member_branches` (
    `id` VARCHAR(191) NOT NULL,
    `member_id` VARCHAR(191) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    INDEX `member_branches_branch_id_idx`(`branch_id`),
    UNIQUE INDEX `member_branches_member_id_branch_id_key`(`member_id`, `branch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `security_permissions` ADD CONSTRAINT `security_permissions_permission_group_id_fkey` FOREIGN KEY (`permission_group_id`) REFERENCES `security_permission_groups`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_permission_roles` ADD CONSTRAINT `security_permission_roles_invite_role_id_fkey` FOREIGN KEY (`invite_role_id`) REFERENCES `security_roles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_roles` ADD CONSTRAINT `security_roles_permission_group_id_fkey` FOREIGN KEY (`permission_group_id`) REFERENCES `security_permission_groups`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_permission_groups` ADD CONSTRAINT `security_permission_groups_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `member_branches` ADD CONSTRAINT `member_branches_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `user_company_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `member_branches` ADD CONSTRAINT `member_branches_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
