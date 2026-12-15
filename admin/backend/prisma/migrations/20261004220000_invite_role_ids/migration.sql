-- Several "invites as" roles per role + permission (one per app, or more), instead of one.
ALTER TABLE `security_permission_roles` ADD COLUMN `invite_role_ids` JSON NULL;

UPDATE `security_permission_roles` SET `invite_role_ids` = JSON_ARRAY(`invite_role_id`) WHERE `invite_role_id` IS NOT NULL;

ALTER TABLE `security_permission_roles` DROP FOREIGN KEY `security_permission_roles_invite_role_id_fkey`;

ALTER TABLE `security_permission_roles` DROP COLUMN `invite_role_id`;
