-- Signup approval was removed (signups get access immediately); its empty table goes too.
-- DropForeignKey
ALTER TABLE `application_forms` DROP FOREIGN KEY `application_forms_group_id_fkey`;

-- DropForeignKey
ALTER TABLE `application_forms` DROP FOREIGN KEY `application_forms_permission_id_fkey`;

-- DropForeignKey
ALTER TABLE `application_forms` DROP FOREIGN KEY `application_forms_role_id_fkey`;

-- DropForeignKey
ALTER TABLE `application_forms` DROP FOREIGN KEY `application_forms_user_id_fkey`;

-- DropTable
DROP TABLE `application_forms`;

