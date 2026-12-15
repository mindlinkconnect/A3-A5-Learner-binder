-- AlterTable
ALTER TABLE `domain_events` ADD COLUMN `tenant_id` VARCHAR(36) NULL;

-- CreateTable
CREATE TABLE `event_deliveries` (
    `consumer` VARCHAR(40) NOT NULL,
    `event_id` VARCHAR(36) NOT NULL,
    `delivered_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `event_deliveries_event_id_idx`(`event_id`),
    PRIMARY KEY (`consumer`, `event_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `event_consumers` (
    `name` VARCHAR(40) NOT NULL,
    `since` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`name`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `domain_events_created_at_idx` ON `domain_events`(`created_at`);

-- AddForeignKey
ALTER TABLE `event_deliveries` ADD CONSTRAINT `event_deliveries_event_id_fkey` FOREIGN KEY (`event_id`) REFERENCES `domain_events`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
