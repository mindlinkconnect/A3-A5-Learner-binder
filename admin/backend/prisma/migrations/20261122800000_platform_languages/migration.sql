-- AlterTable: which UI languages people may choose, and the default (Settings > General)
ALTER TABLE `platform_settings` ADD COLUMN `enabled_languages` JSON NULL,
    ADD COLUMN `default_language` VARCHAR(10) NOT NULL DEFAULT 'en';
