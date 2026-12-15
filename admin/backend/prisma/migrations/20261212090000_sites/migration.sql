-- Sites (admin docs/superpowers/specs/2026-12-12-sites-design.md): each school's sign-in link, its apps, and the
-- requests to join a school that its admin approves. Then the Admin menu's Sites page and the Super Administrator's access.
-- CreateTable
CREATE TABLE `sites` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `website` VARCHAR(255) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `sites_code_key`(`code`),
    INDEX `sites_company_id_idx`(`company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `site_apps` (
    `site_id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,

    INDEX `site_apps_group_id_idx`(`group_id`),
    PRIMARY KEY (`site_id`, `group_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `join_requests` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `site_id` VARCHAR(191) NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'pending',
    `decided_by_id` VARCHAR(191) NULL,
    `decided_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `join_requests_company_id_status_idx`(`company_id`, `status`),
    INDEX `join_requests_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `sites` ADD CONSTRAINT `sites_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sites` ADD CONSTRAINT `sites_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `security_users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `site_apps` ADD CONSTRAINT `site_apps_site_id_fkey` FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `site_apps` ADD CONSTRAINT `site_apps_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `security_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `join_requests` ADD CONSTRAINT `join_requests_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `join_requests` ADD CONSTRAINT `join_requests_site_id_fkey` FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `join_requests` ADD CONSTRAINT `join_requests_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `join_requests` ADD CONSTRAINT `join_requests_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `security_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `join_requests` ADD CONSTRAINT `join_requests_decided_by_id_fkey` FOREIGN KEY (`decided_by_id`) REFERENCES `security_users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


-- Admin > Organization > Sites, after Locations. No-op where the Admin group or the Organization module doesn't exist.
INSERT INTO `security_routes` (`id`, `group_id`, `parent_id`, `sort_order`, `icon`, `route_code`, `route_path`, `name`, `is_active`)
SELECT UUID(), g.`id`, p.`id`, 5, 'Globe', 'ORG_SITES', '/organization/sites', 'Sites', true
FROM `security_groups` g JOIN `security_routes` p ON p.`route_code` = 'ORG_MODULE'
WHERE g.`domain` = 'admin' AND NOT EXISTS (SELECT 1 FROM `security_routes` WHERE `route_code` = 'ORG_SITES')
LIMIT 1;

-- Platform-wide (no company), like the other admin pages' rows for the Super Administrator.
INSERT INTO `security_access_permissions` (`id`, `permission_id`, `route_id`, `company_id`, `can_create`, `can_read`, `can_update`, `can_delete`, `can_archive`, `is_paid`)
SELECT UUID(), sp.`id`, r.`id`, NULL, true, true, true, true, true, false
FROM `security_permissions` sp JOIN `security_routes` r ON r.`route_code` = 'ORG_SITES'
WHERE sp.`name` = 'Super Administrator'
  AND NOT EXISTS (SELECT 1 FROM `security_access_permissions` a WHERE a.`permission_id` = sp.`id` AND a.`route_id` = r.`id`);
