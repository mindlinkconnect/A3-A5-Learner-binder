-- Therapy (docs/therapy/README.md §3) + audit_logs.company_id so audit history can be filtered per company (§9).
-- AlterTable
ALTER TABLE `audit_logs` ADD COLUMN `company_id` VARCHAR(36) NULL;

-- CreateTable
CREATE TABLE `therapy_students` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `location_id` VARCHAR(191) NULL,
    `student_number` VARCHAR(100) NULL,
    `first_name` VARCHAR(100) NOT NULL,
    `last_name` VARCHAR(100) NOT NULL,
    `preferred_name` VARCHAR(100) NULL,
    `date_of_birth` DATE NULL,
    `primary_language` VARCHAR(50) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `therapy_students_company_id_location_id_idx`(`company_id`, `location_id`),
    UNIQUE INDEX `therapy_students_company_id_student_number_key`(`company_id`, `student_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_care_team` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `role` VARCHAR(20) NOT NULL,
    `starts_on` DATE NULL,
    `ends_on` DATE NULL,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `therapy_care_team_company_id_user_id_idx`(`company_id`, `user_id`),
    UNIQUE INDEX `therapy_care_team_student_id_user_id_role_key`(`student_id`, `user_id`, `role`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_guardians` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `name` VARCHAR(200) NOT NULL,
    `relationship` VARCHAR(30) NOT NULL,
    `email` VARCHAR(255) NULL,
    `phone` VARCHAR(50) NULL,
    `is_primary` BOOLEAN NOT NULL DEFAULT false,
    `consent_status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    `consent_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `therapy_guardians_company_id_student_id_idx`(`company_id`, `student_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_ieps` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `start_date` DATE NOT NULL,
    `end_date` DATE NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `present_levels` JSON NULL,
    `accommodations` JSON NULL,
    `services` JSON NULL,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `therapy_ieps_company_id_student_id_idx`(`company_id`, `student_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_goals` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `iep_id` VARCHAR(191) NULL,
    `service_type` VARCHAR(20) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `measurement_type` VARCHAR(20) NOT NULL,
    `baseline` DECIMAL(10, 2) NULL,
    `baseline_date` DATE NULL,
    `target` DECIMAL(10, 2) NULL,
    `mastery_consecutive` INTEGER NULL,
    `target_date` DATE NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `version` INTEGER NOT NULL DEFAULT 1,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `therapy_goals_company_id_student_id_idx`(`company_id`, `student_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_goal_versions` (
    `id` VARCHAR(191) NOT NULL,
    `goal_id` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL,
    `snapshot` JSON NOT NULL,
    `change_reason` VARCHAR(500) NULL,
    `changed_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `therapy_goal_versions_goal_id_version_key`(`goal_id`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_sessions` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `location_id` VARCHAR(191) NULL,
    `room` VARCHAR(100) NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `provider_id` VARCHAR(191) NOT NULL,
    `service_type` VARCHAR(20) NOT NULL,
    `delivery_mode` VARCHAR(20) NOT NULL DEFAULT 'in_person',
    `scheduled_start` DATETIME(3) NULL,
    `scheduled_end` DATETIME(3) NULL,
    `actual_start` DATETIME(3) NULL,
    `actual_end` DATETIME(3) NULL,
    `attendance` VARCHAR(20) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'scheduled',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `therapy_sessions_company_id_location_id_idx`(`company_id`, `location_id`),
    INDEX `therapy_sessions_student_id_scheduled_start_idx`(`student_id`, `scheduled_start`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_measurements` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `goal_id` VARCHAR(191) NOT NULL,
    `session_id` VARCHAR(191) NULL,
    `measured_by_id` VARCHAR(191) NULL,
    `value` DECIMAL(10, 2) NOT NULL,
    `numerator` INTEGER NULL,
    `denominator` INTEGER NULL,
    `prompt_level` VARCHAR(20) NULL,
    `notes` TEXT NULL,
    `measured_at` DATETIME(3) NOT NULL,
    `voided_at` DATETIME(3) NULL,
    `void_reason` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `therapy_measurements_goal_id_measured_at_idx`(`goal_id`, `measured_at`),
    INDEX `therapy_measurements_company_id_student_id_idx`(`company_id`, `student_id`),
    INDEX `therapy_measurements_session_id_idx`(`session_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_notes` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `session_id` VARCHAR(191) NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `note_type` VARCHAR(20) NOT NULL DEFAULT 'soap',
    `content` JSON NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `version` INTEGER NOT NULL DEFAULT 1,
    `amends_id` VARCHAR(191) NULL,
    `amend_reason` VARCHAR(500) NULL,
    `signed_by_id` VARCHAR(191) NULL,
    `signed_at` DATETIME(3) NULL,
    `ai_draft_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `therapy_notes_company_id_student_id_idx`(`company_id`, `student_id`),
    INDEX `therapy_notes_session_id_idx`(`session_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `audit_logs_company_id_created_at_idx` ON `audit_logs`(`company_id`, `created_at`);

-- AddForeignKey
ALTER TABLE `therapy_students` ADD CONSTRAINT `therapy_students_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_students` ADD CONSTRAINT `therapy_students_location_id_fkey` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_care_team` ADD CONSTRAINT `therapy_care_team_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_guardians` ADD CONSTRAINT `therapy_guardians_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_ieps` ADD CONSTRAINT `therapy_ieps_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_goals` ADD CONSTRAINT `therapy_goals_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_goals` ADD CONSTRAINT `therapy_goals_iep_id_fkey` FOREIGN KEY (`iep_id`) REFERENCES `therapy_ieps`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_goal_versions` ADD CONSTRAINT `therapy_goal_versions_goal_id_fkey` FOREIGN KEY (`goal_id`) REFERENCES `therapy_goals`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_sessions` ADD CONSTRAINT `therapy_sessions_location_id_fkey` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_sessions` ADD CONSTRAINT `therapy_sessions_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_measurements` ADD CONSTRAINT `therapy_measurements_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_measurements` ADD CONSTRAINT `therapy_measurements_goal_id_fkey` FOREIGN KEY (`goal_id`) REFERENCES `therapy_goals`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_measurements` ADD CONSTRAINT `therapy_measurements_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `therapy_sessions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_notes` ADD CONSTRAINT `therapy_notes_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_notes` ADD CONSTRAINT `therapy_notes_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `therapy_sessions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_notes` ADD CONSTRAINT `therapy_notes_amends_id_fkey` FOREIGN KEY (`amends_id`) REFERENCES `therapy_notes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
