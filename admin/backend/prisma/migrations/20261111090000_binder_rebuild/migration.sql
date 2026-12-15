-- DropForeignKey
ALTER TABLE `therapy_ai_drafts` DROP FOREIGN KEY `therapy_ai_drafts_goal_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_ai_drafts` DROP FOREIGN KEY `therapy_ai_drafts_meeting_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_ai_drafts` DROP FOREIGN KEY `therapy_ai_drafts_session_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_ai_drafts` DROP FOREIGN KEY `therapy_ai_drafts_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_care_team` DROP FOREIGN KEY `therapy_care_team_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_chat_reads` DROP FOREIGN KEY `therapy_chat_reads_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_checkins` DROP FOREIGN KEY `therapy_checkins_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_class_observations` DROP FOREIGN KEY `therapy_class_observations_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_class_observations` DROP FOREIGN KEY `therapy_class_observations_update_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_class_staff` DROP FOREIGN KEY `therapy_class_staff_class_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_class_students` DROP FOREIGN KEY `therapy_class_students_class_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_class_students` DROP FOREIGN KEY `therapy_class_students_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_class_updates` DROP FOREIGN KEY `therapy_class_updates_class_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_dimension_scores` DROP FOREIGN KEY `therapy_dimension_scores_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_dimension_scores` DROP FOREIGN KEY `therapy_dimension_scores_term_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_document_requests` DROP FOREIGN KEY `therapy_document_requests_requested_from_guardian_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_document_requests` DROP FOREIGN KEY `therapy_document_requests_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_documents` DROP FOREIGN KEY `therapy_documents_request_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_documents` DROP FOREIGN KEY `therapy_documents_session_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_documents` DROP FOREIGN KEY `therapy_documents_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_family_posts` DROP FOREIGN KEY `therapy_family_posts_parent_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_family_posts` DROP FOREIGN KEY `therapy_family_posts_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_form_requests` DROP FOREIGN KEY `therapy_form_requests_guardian_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_form_requests` DROP FOREIGN KEY `therapy_form_requests_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_form_requests` DROP FOREIGN KEY `therapy_form_requests_template_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_goal_versions` DROP FOREIGN KEY `therapy_goal_versions_goal_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_goals` DROP FOREIGN KEY `therapy_goals_iep_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_goals` DROP FOREIGN KEY `therapy_goals_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_guardian_invites` DROP FOREIGN KEY `therapy_guardian_invites_guardian_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_guardian_invites` DROP FOREIGN KEY `therapy_guardian_invites_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_guardians` DROP FOREIGN KEY `therapy_guardians_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_ieps` DROP FOREIGN KEY `therapy_ieps_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_measurements` DROP FOREIGN KEY `therapy_measurements_goal_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_measurements` DROP FOREIGN KEY `therapy_measurements_session_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_measurements` DROP FOREIGN KEY `therapy_measurements_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_meetings` DROP FOREIGN KEY `therapy_meetings_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_messages` DROP FOREIGN KEY `therapy_messages_parent_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_messages` DROP FOREIGN KEY `therapy_messages_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_notes` DROP FOREIGN KEY `therapy_notes_amends_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_notes` DROP FOREIGN KEY `therapy_notes_session_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_notes` DROP FOREIGN KEY `therapy_notes_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_observations` DROP FOREIGN KEY `therapy_observations_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_reports` DROP FOREIGN KEY `therapy_reports_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_session_series` DROP FOREIGN KEY `therapy_session_series_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_sessions` DROP FOREIGN KEY `therapy_sessions_location_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_sessions` DROP FOREIGN KEY `therapy_sessions_series_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_sessions` DROP FOREIGN KEY `therapy_sessions_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_settings` DROP FOREIGN KEY `therapy_settings_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_student_status_changes` DROP FOREIGN KEY `therapy_student_status_changes_student_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_students` DROP FOREIGN KEY `therapy_students_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_students` DROP FOREIGN KEY `therapy_students_location_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_team_goal_updates` DROP FOREIGN KEY `therapy_team_goal_updates_team_goal_id_fkey`;

-- DropForeignKey
ALTER TABLE `therapy_team_goals` DROP FOREIGN KEY `therapy_team_goals_student_id_fkey`;

-- DropTable
DROP TABLE `therapy_ai_drafts`;

-- DropTable
DROP TABLE `therapy_calendar_feeds`;

-- DropTable
DROP TABLE `therapy_care_team`;

-- DropTable
DROP TABLE `therapy_chat_reads`;

-- DropTable
DROP TABLE `therapy_checkins`;

-- DropTable
DROP TABLE `therapy_class_observations`;

-- DropTable
DROP TABLE `therapy_class_staff`;

-- DropTable
DROP TABLE `therapy_class_students`;

-- DropTable
DROP TABLE `therapy_class_updates`;

-- DropTable
DROP TABLE `therapy_classes`;

-- DropTable
DROP TABLE `therapy_dimension_scores`;

-- DropTable
DROP TABLE `therapy_document_requests`;

-- DropTable
DROP TABLE `therapy_documents`;

-- DropTable
DROP TABLE `therapy_family_posts`;

-- DropTable
DROP TABLE `therapy_form_requests`;

-- DropTable
DROP TABLE `therapy_form_templates`;

-- DropTable
DROP TABLE `therapy_goal_versions`;

-- DropTable
DROP TABLE `therapy_goals`;

-- DropTable
DROP TABLE `therapy_guardian_invites`;

-- DropTable
DROP TABLE `therapy_guardians`;

-- DropTable
DROP TABLE `therapy_ieps`;

-- DropTable
DROP TABLE `therapy_measurements`;

-- DropTable
DROP TABLE `therapy_meetings`;

-- DropTable
DROP TABLE `therapy_messages`;

-- DropTable
DROP TABLE `therapy_notes`;

-- DropTable
DROP TABLE `therapy_observations`;

-- DropTable
DROP TABLE `therapy_report_samples`;

-- DropTable
DROP TABLE `therapy_reports`;

-- DropTable
DROP TABLE `therapy_rule_sets`;

-- DropTable
DROP TABLE `therapy_session_series`;

-- DropTable
DROP TABLE `therapy_sessions`;

-- DropTable
DROP TABLE `therapy_settings`;

-- DropTable
DROP TABLE `therapy_student_status_changes`;

-- DropTable
DROP TABLE `therapy_students`;

-- DropTable
DROP TABLE `therapy_team_goal_updates`;

-- DropTable
DROP TABLE `therapy_team_goals`;

-- DropTable
DROP TABLE `therapy_terms`;

-- CreateTable
CREATE TABLE `binder_learners` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `location_id` VARCHAR(191) NULL,
    `learner_number` VARCHAR(100) NULL,
    `first_name` VARCHAR(100) NOT NULL,
    `last_name` VARCHAR(100) NOT NULL,
    `preferred_name` VARCHAR(100) NULL,
    `date_of_birth` DATE NULL,
    `level_code` VARCHAR(10) NULL,
    `grade_label` VARCHAR(50) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `binder_learners_company_id_status_idx`(`company_id`, `status`),
    UNIQUE INDEX `binder_learners_company_id_learner_number_key`(`company_id`, `learner_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_care_team` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `role` VARCHAR(20) NOT NULL,
    `starts_on` DATE NULL,
    `ends_on` DATE NULL,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_care_team_company_id_user_id_idx`(`company_id`, `user_id`),
    UNIQUE INDEX `binder_care_team_learner_id_user_id_role_key`(`learner_id`, `user_id`, `role`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_classes` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(200) NOT NULL,
    `level_code` VARCHAR(10) NULL,
    `description` TEXT NULL,
    `location_id` VARCHAR(191) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_classes_company_id_idx`(`company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_class_learners` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_class_learners_learner_id_idx`(`learner_id`),
    UNIQUE INDEX `binder_class_learners_class_id_learner_id_key`(`class_id`, `learner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_class_staff` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_class_staff_user_id_idx`(`user_id`),
    UNIQUE INDEX `binder_class_staff_class_id_user_id_key`(`class_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_rule_sets` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL,
    `rules` JSON NOT NULL,
    `note` VARCHAR(500) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `binder_rule_sets_company_id_version_key`(`company_id`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_terms` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `school_year` VARCHAR(20) NOT NULL,
    `quarter` INTEGER NOT NULL,
    `theme` VARCHAR(100) NULL,
    `starts_on` DATE NOT NULL,
    `ends_on` DATE NOT NULL,
    `locked_at` DATETIME(3) NULL,
    `locked_by_id` VARCHAR(191) NULL,
    `rule_set_version` INTEGER NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `binder_terms_company_id_school_year_quarter_key`(`company_id`, `school_year`, `quarter`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_observations` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NULL,
    `observed_on` DATE NOT NULL,
    `subject` VARCHAR(100) NULL,
    `kind` VARCHAR(20) NOT NULL DEFAULT 'formative',
    `observations` JSON NULL,
    `ratings` JSON NULL,
    `points` DECIMAL(8, 2) NULL,
    `total` DECIMAL(8, 2) NULL,
    `note` VARCHAR(1000) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_observations_learner_id_observed_on_idx`(`learner_id`, `observed_on`),
    INDEX `binder_observations_company_id_observed_on_idx`(`company_id`, `observed_on`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_dimension_scores` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `term_id` VARCHAR(191) NOT NULL,
    `dimension` VARCHAR(20) NOT NULL,
    `score_pct` DECIMAL(5, 2) NOT NULL,
    `band` VARCHAR(20) NOT NULL,
    `rule_set_version` INTEGER NOT NULL,
    `entries` INTEGER NOT NULL,
    `computed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_dimension_scores_company_id_term_id_idx`(`company_id`, `term_id`),
    UNIQUE INDEX `binder_dimension_scores_learner_id_term_id_dimension_key`(`learner_id`, `term_id`, `dimension`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `binder_learners` ADD CONSTRAINT `binder_learners_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_learners` ADD CONSTRAINT `binder_learners_location_id_fkey` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_care_team` ADD CONSTRAINT `binder_care_team_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_class_learners` ADD CONSTRAINT `binder_class_learners_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `binder_classes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_class_learners` ADD CONSTRAINT `binder_class_learners_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_class_staff` ADD CONSTRAINT `binder_class_staff_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `binder_classes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_observations` ADD CONSTRAINT `binder_observations_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_dimension_scores` ADD CONSTRAINT `binder_dimension_scores_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_dimension_scores` ADD CONSTRAINT `binder_dimension_scores_term_id_fkey` FOREIGN KEY (`term_id`) REFERENCES `binder_terms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

