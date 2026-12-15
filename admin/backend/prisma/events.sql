-- The events database (docs/DATABASE-SPLIT-PLAN.md): the channel between apps once each has its own database.
-- The same three tables as in each app's own database (prisma/schema/erp.prisma). npm run events:setup creates them;
-- safe to run again.
CREATE TABLE IF NOT EXISTS `domain_events` (
    `id` VARCHAR(191) NOT NULL,
    `type` VARCHAR(100) NOT NULL,
    `payload` JSON NOT NULL,
    `actor_id` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `published_at` DATETIME(3) NULL,
    `tenant_id` VARCHAR(36) NULL,

    INDEX `domain_events_published_at_idx`(`published_at`),
    INDEX `domain_events_type_idx`(`type`),
    INDEX `domain_events_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `event_deliveries` (
    `consumer` VARCHAR(40) NOT NULL,
    `event_id` VARCHAR(36) NOT NULL,
    `delivered_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `event_deliveries_event_id_idx`(`event_id`),
    PRIMARY KEY (`consumer`, `event_id`),
    CONSTRAINT `event_deliveries_event_id_fkey` FOREIGN KEY (`event_id`) REFERENCES `domain_events`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `event_consumers` (
    `name` VARCHAR(40) NOT NULL,
    `since` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`name`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
