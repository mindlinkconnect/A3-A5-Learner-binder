-- Groups offered as an application to pick on the login and signup pages.
ALTER TABLE `security_groups` ADD COLUMN `is_selectable` BOOLEAN NOT NULL DEFAULT false;
