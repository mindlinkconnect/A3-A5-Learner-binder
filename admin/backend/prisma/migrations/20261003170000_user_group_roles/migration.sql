-- Signing up for several apps: the user's role in each app they aren't signed into waits here.
-- CreateTable
CREATE TABLE `user_group_roles` (
    `user_id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `role_id` VARCHAR(191) NOT NULL,
    `permission_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `user_group_roles_group_id_idx`(`group_id`),
    INDEX `user_group_roles_role_id_idx`(`role_id`),
    INDEX `user_group_roles_permission_id_idx`(`permission_id`),
    PRIMARY KEY (`user_id`, `group_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `user_group_roles` ADD CONSTRAINT `user_group_roles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_group_roles` ADD CONSTRAINT `user_group_roles_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `security_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_group_roles` ADD CONSTRAINT `user_group_roles_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `security_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_group_roles` ADD CONSTRAINT `user_group_roles_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `security_permissions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

