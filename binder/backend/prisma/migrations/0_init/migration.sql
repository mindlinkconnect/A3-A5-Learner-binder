-- CreateTable
CREATE TABLE `binder_work_cycles` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NULL,
    `observed_on` DATE NOT NULL,
    `area` VARCHAR(30) NOT NULL,
    `work` VARCHAR(120) NOT NULL,
    `chosen_freely` BOOLEAN NOT NULL DEFAULT true,
    `concentration` VARCHAR(20) NOT NULL,
    `minutes` INTEGER NULL,
    `repetitions` INTEGER NULL,
    `stage` VARCHAR(20) NOT NULL,
    `next_lesson` VARCHAR(120) NULL,
    `note` VARCHAR(1000) NULL,
    `social` VARCHAR(20) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `client_id` VARCHAR(64) NULL,

    INDEX `binder_work_cycles_learner_id_observed_on_idx`(`learner_id`, `observed_on`),
    INDEX `binder_work_cycles_company_id_observed_on_idx`(`company_id`, `observed_on`),
    UNIQUE INDEX `binder_work_cycles_company_id_client_id_key`(`company_id`, `client_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_ce_modules` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `number` INTEGER NOT NULL,
    `title` VARCHAR(200) NULL,
    `description` VARCHAR(1000) NULL,

    UNIQUE INDEX `binder_ce_modules_company_id_number_key`(`company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_ce_progress` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `module_number` INTEGER NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'in_progress',
    `percent` INTEGER NOT NULL DEFAULT 0,
    `note` VARCHAR(2000) NULL,
    `submitted_at` DATETIME(3) NULL,
    `decided_at` DATETIME(3) NULL,
    `decided_by_id` VARCHAR(191) NULL,
    `decision_note` VARCHAR(1000) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `binder_ce_progress_company_id_user_id_module_number_key`(`company_id`, `user_id`, `module_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_ce_files` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `progress_id` VARCHAR(191) NOT NULL,
    `file_name` VARCHAR(255) NOT NULL,
    `mime_type` VARCHAR(100) NOT NULL,
    `size` INTEGER NOT NULL,
    `sha256` VARCHAR(64) NOT NULL,
    `storage_key` VARCHAR(500) NOT NULL,
    `scan_status` VARCHAR(20) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_ce_files_progress_id_idx`(`progress_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_coaching_notes` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `teacher_id` VARCHAR(191) NOT NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(30) NOT NULL,
    `body` VARCHAR(2000) NOT NULL,
    `on` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_coaching_notes_teacher_id_on_idx`(`teacher_id`, `on`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_class_notes` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `held_on` DATE NOT NULL,
    `body` TEXT NOT NULL,
    `ai_model` VARCHAR(200) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_class_notes_class_id_held_on_idx`(`class_id`, `held_on`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_standards` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `subject` VARCHAR(40) NOT NULL,
    `strand` VARCHAR(100) NOT NULL,
    `stage` VARCHAR(10) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `statement` VARCHAR(500) NOT NULL,
    `outcome` VARCHAR(300) NULL,
    `deped_code` VARCHAR(40) NULL,
    `method` VARCHAR(200) NULL,
    `evidence` VARCHAR(200) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_standards_company_id_subject_idx`(`company_id`, `subject`),
    UNIQUE INDEX `binder_standards_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_units` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `term_id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(100) NOT NULL,
    `week_from` INTEGER NOT NULL,
    `week_to` INTEGER NOT NULL,
    `spiral_note` VARCHAR(200) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_units_class_id_term_id_idx`(`class_id`, `term_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_lessons` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `on_date` DATE NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `approach` VARCHAR(20) NOT NULL,
    `kind` VARCHAR(20) NOT NULL DEFAULT 'lesson',
    `minutes` INTEGER NULL,
    `standards` JSON NOT NULL,
    `steps` JSON NOT NULL,
    `materials` VARCHAR(500) NULL,
    `extension` VARCHAR(300) NULL,
    `extension_learners` JSON NULL,
    `support` VARCHAR(300) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_lessons_class_id_on_date_idx`(`class_id`, `on_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_devices` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `name` VARCHAR(100) NOT NULL,
    `platform` VARCHAR(20) NOT NULL,
    `secret_hash` VARCHAR(64) NOT NULL,
    `session_id` VARCHAR(191) NULL,
    `push_token` VARCHAR(200) NULL,
    `last_seen_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `wipe_requested_at` DATETIME(3) NULL,
    `wipe_requested_by_id` VARCHAR(191) NULL,
    `wiped_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_devices_company_id_idx`(`company_id`),
    INDEX `binder_devices_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_guardians` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `name` VARCHAR(150) NOT NULL,
    `relationship` VARCHAR(20) NOT NULL,
    `email` VARCHAR(200) NULL,
    `phone` VARCHAR(40) NULL,
    `access` VARCHAR(10) NOT NULL DEFAULT 'full',
    `can_pick_up` BOOLEAN NOT NULL DEFAULT true,
    `language` VARCHAR(5) NOT NULL DEFAULT 'en',
    `paused_at` DATETIME(3) NULL,
    `paused_by_id` VARCHAR(191) NULL,
    `pause_reason` TEXT NULL,
    `pause_review_on` DATE NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_guardians_user_id_idx`(`user_id`),
    INDEX `binder_guardians_company_id_idx`(`company_id`),
    UNIQUE INDEX `binder_guardians_learner_id_user_id_key`(`learner_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_calendar_feeds` (
    `user_id` VARCHAR(191) NOT NULL,
    `token_hash` VARCHAR(64) NOT NULL,
    `token_sealed` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `binder_calendar_feeds_token_hash_key`(`token_hash`),
    PRIMARY KEY (`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_guardian_invites` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `guardian_id` VARCHAR(191) NOT NULL,
    `code_hash` VARCHAR(64) NOT NULL,
    `email` VARCHAR(200) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `invited_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `binder_guardian_invites_code_hash_key`(`code_hash`),
    INDEX `binder_guardian_invites_guardian_id_idx`(`guardian_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_data_requests` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NULL,
    `subject` VARCHAR(10) NOT NULL DEFAULT 'learner',
    `requested_by` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `details` TEXT NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'received',
    `identity_at` DATETIME(3) NULL,
    `due_on` DATE NOT NULL,
    `messages` JSON NOT NULL,
    `handled_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_data_requests_company_id_status_idx`(`company_id`, `status`),
    INDEX `binder_data_requests_requested_by_idx`(`requested_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_conference_slots` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `teacher_id` VARCHAR(191) NOT NULL,
    `starts_at` DATETIME(3) NOT NULL,
    `minutes` INTEGER NOT NULL DEFAULT 15,
    `room` VARCHAR(60) NULL,
    `learner_id` VARCHAR(191) NULL,
    `guardian_user` VARCHAR(191) NULL,
    `mode` VARCHAR(20) NULL,
    `topic` VARCHAR(300) NULL,
    `language` VARCHAR(5) NULL,
    `booked_at` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_conference_slots_class_id_starts_at_idx`(`class_id`, `starts_at`),
    UNIQUE INDEX `binder_conference_slots_teacher_id_starts_at_key`(`teacher_id`, `starts_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_problem_reports` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `screen` VARCHAR(100) NOT NULL,
    `what` TEXT NOT NULL,
    `app_version` VARCHAR(40) NULL,
    `browser` VARCHAR(300) NULL,
    `page` VARCHAR(200) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'open',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_problem_reports_company_id_status_idx`(`company_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_consents` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `type` VARCHAR(20) NOT NULL,
    `version` VARCHAR(20) NOT NULL DEFAULT '1',
    `status` VARCHAR(20) NOT NULL DEFAULT 'sent',
    `sent_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reminders` INTEGER NOT NULL DEFAULT 0,
    `last_reminded_at` DATETIME(3) NULL,
    `signed_at` DATETIME(3) NULL,
    `signed_by_name` VARCHAR(150) NULL,
    `signed_by_user_id` VARCHAR(191) NULL,
    `signed_via` VARCHAR(20) NULL,
    `fingerprint` VARCHAR(64) NULL,
    `withdrawn_at` DATETIME(3) NULL,
    `withdrawn_by_id` VARCHAR(191) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_consents_learner_id_type_created_at_idx`(`learner_id`, `type`, `created_at`),
    INDEX `binder_consents_company_id_type_idx`(`company_id`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_screening_groups` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `scheduled_at` DATETIME(3) NOT NULL,
    `room` VARCHAR(60) NULL,
    `mode` VARCHAR(20) NOT NULL DEFAULT 'read_aloud',
    `kind` VARCHAR(20) NOT NULL DEFAULT 'baseline',
    `status` VARCHAR(20) NOT NULL DEFAULT 'scheduled',
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_screening_groups_company_id_scheduled_at_idx`(`company_id`, `scheduled_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_screening_members` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `removed_at` DATETIME(3) NULL,

    INDEX `binder_screening_members_learner_id_idx`(`learner_id`),
    UNIQUE INDEX `binder_screening_members_group_id_learner_id_key`(`group_id`, `learner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_mlcat_results` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `client_id` VARCHAR(191) NOT NULL,
    `external_id` VARCHAR(100) NOT NULL,
    `screened_on` DATE NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `domains` TEXT NOT NULL,
    `safety_flag` BOOLEAN NOT NULL DEFAULT false,
    `psychologist_reviewed` BOOLEAN NOT NULL DEFAULT false,
    `reviewed_by_id` VARCHAR(191) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `received_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_mlcat_results_learner_id_screened_on_idx`(`learner_id`, `screened_on`),
    UNIQUE INDEX `binder_mlcat_results_company_id_external_id_key`(`company_id`, `external_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_mlcat_clients` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `key_id` VARCHAR(40) NOT NULL,
    `secret` TEXT NOT NULL,
    `allowed_ips` VARCHAR(500) NULL,
    `last_used_at` DATETIME(3) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `revoked_at` DATETIME(3) NULL,

    UNIQUE INDEX `binder_mlcat_clients_key_id_key`(`key_id`),
    INDEX `binder_mlcat_clients_company_id_idx`(`company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_referrals` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `stage` VARCHAR(30) NOT NULL DEFAULT 'teacher_concern',
    `stage_since` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `history` JSON NOT NULL,
    `concern_id` VARCHAR(191) NULL,
    `opened_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `closed_at` DATETIME(3) NULL,

    INDEX `binder_referrals_company_id_stage_idx`(`company_id`, `stage`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_plans` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `starts_on` DATE NOT NULL,
    `ends_on` DATE NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_plans_learner_id_idx`(`learner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_plan_goals` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `plan_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `strand` VARCHAR(100) NULL,
    `baseline` DECIMAL(5, 2) NULL,
    `target` DECIMAL(5, 2) NOT NULL,
    `mastery_consecutive` INTEGER NOT NULL DEFAULT 3,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `sort` INTEGER NOT NULL DEFAULT 0,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_plan_goals_plan_id_idx`(`plan_id`),
    INDEX `binder_plan_goals_learner_id_status_idx`(`learner_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_plan_checks` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `goal_id` VARCHAR(191) NOT NULL,
    `checked_on` DATE NOT NULL,
    `value` DECIMAL(5, 2) NOT NULL,
    `note` VARCHAR(500) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_plan_checks_goal_id_checked_on_idx`(`goal_id`, `checked_on`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_evidence` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NULL,
    `term_id` VARCHAR(191) NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` VARCHAR(2000) NULL,
    `subject` VARCHAR(100) NULL,
    `criterion` VARCHAR(120) NULL,
    `theme` VARCHAR(100) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `approved_by_id` VARCHAR(191) NULL,
    `shared_at` DATETIME(3) NULL,
    `ask_at_home` VARCHAR(200) NULL,
    `from_home` BOOLEAN NOT NULL DEFAULT false,
    `approved_at` DATETIME(3) NULL,
    `file_name` VARCHAR(255) NOT NULL,
    `mime_type` VARCHAR(100) NOT NULL,
    `size` INTEGER NOT NULL,
    `sha256` VARCHAR(64) NOT NULL,
    `storage_key` VARCHAR(500) NOT NULL,
    `scan_status` VARCHAR(20) NOT NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `binder_evidence_learner_id_created_at_idx`(`learner_id`, `created_at`),
    INDEX `binder_evidence_company_id_class_id_idx`(`company_id`, `class_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_story_replies` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `evidence_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `body` VARCHAR(1000) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_story_replies_evidence_id_created_at_idx`(`evidence_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_user_prefs` (
    `user_id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `reminder_on` BOOLEAN NOT NULL DEFAULT false,
    `reminder_time` VARCHAR(5) NOT NULL DEFAULT '14:45',
    `tz_offset` INTEGER NOT NULL DEFAULT 480,
    `last_reminded_on` DATE NULL,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_user_prefs_reminder_on_idx`(`reminder_on`),
    PRIMARY KEY (`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_reports` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `term_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `strengths` TEXT NOT NULL,
    `next_steps` TEXT NOT NULL,
    `built_from` JSON NOT NULL,
    `fingerprint` VARCHAR(64) NULL,
    `finalized_at` DATETIME(3) NULL,
    `finalized_by_id` VARCHAR(191) NULL,
    `shared_at` DATETIME(3) NULL,
    `shared_by_id` VARCHAR(191) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_reports_class_id_term_id_idx`(`class_id`, `term_id`),
    UNIQUE INDEX `binder_reports_learner_id_term_id_key`(`learner_id`, `term_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_showcase_picks` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `term_id` VARCHAR(191) NOT NULL,
    `evidence_id` VARCHAR(191) NOT NULL,
    `reflection` VARCHAR(500) NULL,
    `reflection_evidence_id` VARCHAR(191) NULL,
    `chosen_with_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `binder_showcase_picks_learner_id_term_id_key`(`learner_id`, `term_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_class_moves` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `to_class_id` VARCHAR(191) NULL,
    `starts_on` DATE NOT NULL,
    `applied_at` DATETIME(3) NULL,
    `note` VARCHAR(200) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_class_moves_applied_at_starts_on_idx`(`applied_at`, `starts_on`),
    INDEX `binder_class_moves_learner_id_idx`(`learner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_staff_roles` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `role` VARCHAR(30) NOT NULL,
    `granted_by_id` VARCHAR(191) NOT NULL,
    `starts_on` DATE NULL,
    `ends_on` DATE NULL,
    `reviewed_at` DATETIME(3) NULL,
    `reviewed_by_id` VARCHAR(191) NULL,
    `revoked_at` DATETIME(3) NULL,
    `revoked_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_staff_roles_company_id_role_idx`(`company_id`, `role`),
    INDEX `binder_staff_roles_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_concerns` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(20) NOT NULL,
    `in_danger` BOOLEAN NOT NULL DEFAULT false,
    `what` TEXT NOT NULL,
    `child_words` TEXT NULL,
    `happened_at` DATETIME(3) NOT NULL,
    `place` VARCHAR(60) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_concerns_learner_id_idx`(`learner_id`),
    UNIQUE INDEX `binder_concerns_company_id_reference_key`(`company_id`, `reference`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_concern_additions` (
    `id` VARCHAR(191) NOT NULL,
    `concern_id` VARCHAR(191) NOT NULL,
    `text` TEXT NOT NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_concern_additions_concern_id_idx`(`concern_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_concern_receipts` (
    `id` VARCHAR(191) NOT NULL,
    `concern_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `as_role` VARCHAR(30) NOT NULL,
    `seen_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_concern_receipts_user_id_seen_at_idx`(`user_id`, `seen_at`),
    UNIQUE INDEX `binder_concern_receipts_concern_id_user_id_key`(`concern_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_records` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(20) NOT NULL,
    `type` VARCHAR(20) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'open',
    `risk` VARCHAR(10) NOT NULL DEFAULT 'low',
    `owner_id` VARCHAR(191) NOT NULL,
    `review_on` DATE NULL,
    `assessment` TEXT NOT NULL,
    `protective_factors` TEXT NULL,
    `support_plan` TEXT NULL,
    `concern_id` VARCHAR(191) NULL,
    `flag_id` VARCHAR(191) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `closed_at` DATETIME(3) NULL,

    INDEX `binder_records_learner_id_idx`(`learner_id`),
    INDEX `binder_records_company_id_status_idx`(`company_id`, `status`),
    UNIQUE INDEX `binder_records_company_id_reference_key`(`company_id`, `reference`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_record_actions` (
    `id` VARCHAR(191) NOT NULL,
    `record_id` VARCHAR(191) NOT NULL,
    `text` VARCHAR(300) NOT NULL,
    `owner_id` VARCHAR(191) NULL,
    `due_on` DATE NULL,
    `done_at` DATETIME(3) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_record_actions_record_id_idx`(`record_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_shares` (
    `id` VARCHAR(191) NOT NULL,
    `record_id` VARCHAR(191) NOT NULL,
    `step` VARCHAR(20) NOT NULL,
    `basis` VARCHAR(20) NOT NULL,
    `parent_concern` BOOLEAN NOT NULL DEFAULT false,
    `include_env` BOOLEAN NOT NULL DEFAULT false,
    `reason` TEXT NOT NULL,
    `authorized_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `binder_shares_record_id_step_key`(`record_id`, `step`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_flags` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(20) NOT NULL,
    `source` VARCHAR(20) NOT NULL,
    `source_id` VARCHAR(191) NULL,
    `raised_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `ack_due_at` DATETIME(3) NOT NULL,
    `escalated_at` DATETIME(3) NULL,
    `acknowledged_by_id` VARCHAR(191) NULL,
    `acknowledged_at` DATETIME(3) NULL,
    `checklist` JSON NULL,
    `note` TEXT NULL,
    `closed_at` DATETIME(3) NULL,
    `closed_by_id` VARCHAR(191) NULL,

    INDEX `binder_flags_company_id_closed_at_idx`(`company_id`, `closed_at`),
    UNIQUE INDEX `binder_flags_company_id_reference_key`(`company_id`, `reference`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_strategies` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `items` JSON NOT NULL,
    `note` VARCHAR(500) NULL,
    `sent_by_id` VARCHAR(191) NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_strategies_learner_id_active_idx`(`learner_id`, `active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_checkin_plans` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `frequency` VARCHAR(20) NOT NULL,
    `weekday` INTEGER NULL,
    `time` VARCHAR(5) NOT NULL,
    `starts_on` DATE NOT NULL,
    `ends_on` DATE NOT NULL,
    `format` VARCHAR(30) NOT NULL,
    `tell_teacher` BOOLEAN NOT NULL DEFAULT true,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `ended_at` DATETIME(3) NULL,

    INDEX `binder_checkin_plans_learner_id_idx`(`learner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_guidance_messages` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `body` VARCHAR(2000) NOT NULL,
    `read_by` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_guidance_messages_learner_id_created_at_idx`(`learner_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_home_context` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `data` TEXT NOT NULL,
    `updated_by_id` VARCHAR(191) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `binder_home_context_learner_id_key`(`learner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_break_glass` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `flag_id` VARCHAR(191) NULL,
    `reason` TEXT NOT NULL,
    `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `ends_at` DATETIME(3) NOT NULL,
    `reviewed_by_id` VARCHAR(191) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `review_note` VARCHAR(1000) NULL,

    INDEX `binder_break_glass_company_id_reviewed_at_idx`(`company_id`, `reviewed_at`),
    INDEX `binder_break_glass_user_id_ends_at_idx`(`user_id`, `ends_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_profiles` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `personality` VARCHAR(60) NOT NULL,
    `secondary` VARCHAR(60) NULL,
    `safeguarding` VARCHAR(60) NULL,
    `environment` JSON NULL,
    `assigned_by_id` VARCHAR(191) NOT NULL,
    `cosigned_by_id` VARCHAR(191) NULL,
    `cosigned_at` DATETIME(3) NULL,
    `next_review_on` DATE NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_profiles_learner_id_created_at_idx`(`learner_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_review_meetings` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `held_on` DATE NOT NULL,
    `attendees` JSON NOT NULL,
    `notes` TEXT NOT NULL,
    `decisions` JSON NULL,
    `actions` JSON NULL,
    `ai_model` VARCHAR(200) NULL,
    `approved_by_id` VARCHAR(191) NULL,
    `approved_at` DATETIME(3) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_review_meetings_learner_id_idx`(`learner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_staff_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `starts_on` DATE NOT NULL,
    `ends_on` DATE NULL,
    `applied_at` DATETIME(3) NULL,
    `ended_at` DATETIME(3) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_staff_assignments_applied_at_starts_on_idx`(`applied_at`, `starts_on`),
    INDEX `binder_staff_assignments_ended_at_ends_on_idx`(`ended_at`, `ends_on`),
    INDEX `binder_staff_assignments_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_staff_invites` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `email` VARCHAR(200) NOT NULL,
    `kind` VARCHAR(30) NOT NULL,
    `class_id` VARCHAR(191) NULL,
    `starts_on` DATE NOT NULL,
    `ends_on` DATE NULL,
    `code_hash` VARCHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `user_id` VARCHAR(191) NULL,
    `invited_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `binder_staff_invites_code_hash_key`(`code_hash`),
    INDEX `binder_staff_invites_company_id_email_idx`(`company_id`, `email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_kid_sessions` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `token_hash` VARCHAR(64) NOT NULL,
    `pin_hash` VARCHAR(100) NOT NULL,
    `pin_tries` INTEGER NOT NULL DEFAULT 0,
    `locked_until` DATETIME(3) NULL,
    `opened_by_id` VARCHAR(191) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `ended_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `binder_kid_sessions_token_hash_key`(`token_hash`),
    INDEX `binder_kid_sessions_company_id_class_id_idx`(`company_id`, `class_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_checkins` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NULL,
    `kid_session_id` VARCHAR(191) NULL,
    `mood` VARCHAR(20) NOT NULL,
    `learning` VARCHAR(20) NULL,
    `wants_talk` BOOLEAN NOT NULL DEFAULT false,
    `handled_by_id` VARCHAR(191) NULL,
    `handled_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_checkins_learner_id_created_at_idx`(`learner_id`, `created_at`),
    INDEX `binder_checkins_company_id_wants_talk_handled_at_idx`(`company_id`, `wants_talk`, `handled_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_goals` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `learner_id` VARCHAR(191) NOT NULL,
    `week_of` DATE NOT NULL,
    `goal` VARCHAR(200) NOT NULL,
    `set_by_id` VARCHAR(191) NOT NULL,
    `feeling` VARCHAR(20) NULL,
    `next_step` VARCHAR(30) NULL,
    `rated_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `binder_goals_learner_id_week_of_key`(`learner_id`, `week_of`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `binder_peer_feedback` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `class_id` VARCHAR(191) NOT NULL,
    `from_learner_id` VARCHAR(191) NOT NULL,
    `week_of` DATE NOT NULL,
    `group_feeling` VARCHAR(20) NOT NULL,
    `star_to_id` VARCHAR(191) NULL,
    `star_reason` VARCHAR(30) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `binder_peer_feedback_class_id_week_of_idx`(`class_id`, `week_of`),
    INDEX `binder_peer_feedback_star_to_id_idx`(`star_to_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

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
    `enrolled_on` DATE NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `left_on` DATE NULL,
    `left_reason` VARCHAR(20) NULL,
    `transfer_school` VARCHAR(150) NULL,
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
    `lock_requested_by_id` VARCHAR(191) NULL,
    `lock_requested_at` DATETIME(3) NULL,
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
    `class_note_id` VARCHAR(191) NULL,
    `quote` VARCHAR(1000) NULL,
    `criterion` VARCHAR(120) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `client_id` VARCHAR(64) NULL,

    INDEX `binder_observations_learner_id_observed_on_idx`(`learner_id`, `observed_on`),
    INDEX `binder_observations_company_id_observed_on_idx`(`company_id`, `observed_on`),
    UNIQUE INDEX `binder_observations_company_id_client_id_key`(`company_id`, `client_id`),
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

-- CreateTable
CREATE TABLE `security_access_permissions` (
    `id` VARCHAR(191) NOT NULL,
    `permission_id` VARCHAR(191) NULL,
    `route_id` VARCHAR(191) NULL,
    `company_id` VARCHAR(191) NULL,
    `can_create` BOOLEAN NOT NULL DEFAULT false,
    `can_read` BOOLEAN NOT NULL DEFAULT true,
    `can_update` BOOLEAN NOT NULL DEFAULT false,
    `can_delete` BOOLEAN NOT NULL DEFAULT false,
    `can_archive` BOOLEAN NOT NULL DEFAULT false,
    `is_paid` BOOLEAN NOT NULL DEFAULT false,

    INDEX `security_access_permissions_company_id_idx`(`company_id`),
    UNIQUE INDEX `security_access_permissions_company_id_permission_id_route_i_key`(`company_id`, `permission_id`, `route_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_groups` (
    `id` VARCHAR(191) NOT NULL,
    `domain` VARCHAR(100) NULL,
    `name` VARCHAR(100) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `show_app_switcher` BOOLEAN NOT NULL DEFAULT false,
    `is_selectable` BOOLEAN NOT NULL DEFAULT false,
    `icon` VARCHAR(50) NULL,

    UNIQUE INDEX `security_groups_domain_key`(`domain`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_permissions` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(200) NULL,
    `hierarchy_rank` DECIMAL(3, 0) NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `company_id` VARCHAR(191) NULL,
    `permission_group_id` VARCHAR(191) NOT NULL,

    INDEX `security_permissions_company_id_idx`(`company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_roles` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NULL,
    `name` VARCHAR(100) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `company_id` VARCHAR(191) NULL,
    `permission_group_id` VARCHAR(191) NULL,

    INDEX `security_roles_company_id_idx`(`company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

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

-- CreateTable
CREATE TABLE `user_company_roles` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `role_id` VARCHAR(191) NULL,
    `permission_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `user_company_roles_company_id_idx`(`company_id`),
    INDEX `user_company_roles_role_id_idx`(`role_id`),
    INDEX `user_company_roles_permission_id_idx`(`permission_id`),
    UNIQUE INDEX `user_company_roles_user_id_company_id_key`(`user_id`, `company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `member_branches` (
    `id` VARCHAR(191) NOT NULL,
    `member_id` VARCHAR(191) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,

    INDEX `member_branches_branch_id_idx`(`branch_id`),
    UNIQUE INDEX `member_branches_member_id_branch_id_key`(`member_id`, `branch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_routes` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NULL,
    `parent_id` VARCHAR(191) NULL,
    `sort_order` INTEGER NULL,
    `icon` VARCHAR(50) NULL,
    `route_code` VARCHAR(100) NULL,
    `route_path` VARCHAR(100) NULL,
    `name` VARCHAR(100) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_logins` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `ip_address` VARCHAR(50) NULL,
    `user_agent` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `last_seen_at` DATETIME(3) NULL,
    `expires_at` DATETIME(3) NULL,
    `revoked_at` DATETIME(3) NULL,
    `stepped_up_at` DATETIME(3) NULL,

    INDEX `security_logins_user_id_revoked_at_idx`(`user_id`, `revoked_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_users` (
    `id` VARCHAR(191) NOT NULL,
    `username` VARCHAR(100) NOT NULL,
    `email` VARCHAR(200) NOT NULL,
    `mobile_number` VARCHAR(100) NULL,
    `first_name` VARCHAR(100) NOT NULL,
    `middle_name` VARCHAR(100) NULL,
    `last_name` VARCHAR(100) NOT NULL,
    `suffix_id` VARCHAR(191) NULL,
    `profile_image_path` VARCHAR(200) NULL,
    `bio` TEXT NULL,
    `location` VARCHAR(200) NULL,
    `company` VARCHAR(200) NULL,
    `blog` VARCHAR(200) NULL,
    `language` VARCHAR(10) NULL,
    `display_name` VARCHAR(60) NULL,
    `role_id` VARCHAR(191) NULL,
    `permission_id` VARCHAR(191) NULL,
    `profile_role_id` VARCHAR(191) NULL,
    `profile_permission_id` VARCHAR(191) NULL,
    `is_active` INTEGER NULL DEFAULT 1,
    `email_verified` BOOLEAN NOT NULL DEFAULT false,
    `external_key` VARCHAR(200) NULL,
    `two_fa_enabled` BOOLEAN NOT NULL DEFAULT false,
    `two_fa_method` VARCHAR(20) NULL,
    `totp_verified` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `security_users_email_key`(`email`),
    UNIQUE INDEX `security_users_external_key_key`(`external_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `auth_policies` (
    `id` VARCHAR(191) NOT NULL DEFAULT 'singleton',
    `max_login_attempts` INTEGER NOT NULL DEFAULT 5,
    `lockout_minutes` INTEGER NOT NULL DEFAULT 15,
    `session_hours` INTEGER NOT NULL DEFAULT 168,
    `allow_signup` BOOLEAN NOT NULL DEFAULT true,
    `allow_totp` BOOLEAN NOT NULL DEFAULT true,
    `allow_email_2fa` BOOLEAN NOT NULL DEFAULT true,
    `allow_email_fallback` BOOLEAN NOT NULL DEFAULT true,
    `backup_code_count` INTEGER NOT NULL DEFAULT 10,
    `require_2fa_min_rank` INTEGER NULL,
    `updated_at` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `platform_settings` (
    `id` VARCHAR(191) NOT NULL DEFAULT 'singleton',
    `company_timezone` VARCHAR(64) NOT NULL DEFAULT 'UTC',
    `enabled_languages` JSON NULL,
    `default_language` VARCHAR(10) NOT NULL DEFAULT 'en',
    `updated_at` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `branches` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NULL,
    `name` VARCHAR(100) NOT NULL,
    `code` VARCHAR(50) NULL,
    `address` VARCHAR(255) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NULL,

    INDEX `branches_company_id_idx`(`company_id`),
    UNIQUE INDEX `branches_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `role_branches` (
    `id` VARCHAR(191) NOT NULL,
    `role_id` VARCHAR(191) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `role_branches_role_id_branch_id_key`(`role_id`, `branch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `companies` (
    `id` VARCHAR(191) NOT NULL,
    `kind` ENUM('company', 'individual') NOT NULL DEFAULT 'company',
    `name` VARCHAR(200) NOT NULL,
    `legal_name` VARCHAR(255) NULL,
    `tax_id` VARCHAR(50) NULL,
    `base_currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
    `timezone` VARCHAR(64) NOT NULL DEFAULT 'UTC',
    `fiscal_year_start` INTEGER NOT NULL DEFAULT 1,
    `settings` JSON NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,
    `created_by_id` VARCHAR(191) NULL,
    `usage_plan_id` VARCHAR(191) NULL,
    `plan_started_at` DATETIME(3) NULL,
    `stripe_subscription_id` VARCHAR(100) NULL,

    INDEX `companies_created_by_id_idx`(`created_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `departments` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `parent_id` VARCHAR(191) NULL,
    `name` VARCHAR(150) NOT NULL,
    `code` VARCHAR(50) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `departments_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `locations` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `parent_id` VARCHAR(191) NULL,
    `type` ENUM('region', 'area', 'district', 'zone', 'headquarters', 'branch', 'store', 'outlet', 'office', 'warehouse', 'facility', 'site', 'campus', 'building', 'floor') NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `code` VARCHAR(50) NULL,
    `address` VARCHAR(255) NULL,
    `city` VARCHAR(100) NULL,
    `country_code` CHAR(2) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `locations_parent_id_idx`(`parent_id`),
    UNIQUE INDEX `locations_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `domain_events` (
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

-- CreateTable
CREATE TABLE `number_sequences` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL DEFAULT '',
    `doc_type` VARCHAR(50) NOT NULL,
    `prefix` VARCHAR(20) NOT NULL DEFAULT '',
    `padding` INTEGER NOT NULL DEFAULT 5,
    `next_value` INTEGER NOT NULL DEFAULT 1,
    `period` VARCHAR(10) NOT NULL DEFAULT '',
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `number_sequences_tenant_id_company_id_doc_type_period_key`(`tenant_id`, `company_id`, `doc_type`, `period`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` VARCHAR(191) NOT NULL,
    `actor_id` VARCHAR(191) NULL,
    `company_id` VARCHAR(36) NULL,
    `actor_name` VARCHAR(200) NOT NULL DEFAULT '',
    `action` VARCHAR(20) NOT NULL,
    `entity` VARCHAR(100) NOT NULL,
    `entity_id` VARCHAR(36) NULL,
    `target_label` VARCHAR(255) NOT NULL DEFAULT '',
    `route_path` VARCHAR(200) NULL,
    `changes` JSON NULL,
    `ip_address` VARCHAR(50) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `audit_logs_actor_id_idx`(`actor_id`),
    INDEX `audit_logs_company_id_created_at_idx`(`company_id`, `created_at`),
    INDEX `audit_logs_entity_idx`(`entity`),
    INDEX `audit_logs_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_worker_runs` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `app` VARCHAR(20) NOT NULL,
    `job` VARCHAR(40) NOT NULL,
    `trigger` VARCHAR(10) NOT NULL,
    `status` VARCHAR(10) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `summary` TEXT NOT NULL,
    `findings` JSON NULL,
    `drafts` JSON NULL,
    `ai_used` BOOLEAN NOT NULL DEFAULT false,
    `notified` INTEGER NOT NULL DEFAULT 0,
    `error` VARCHAR(500) NULL,
    `run_as` VARCHAR(36) NULL,
    `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `finished_at` DATETIME(3) NULL,

    INDEX `ai_worker_runs_company_id_app_job_started_at_idx`(`company_id`, `app`, `job`, `started_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `binder_work_cycles` ADD CONSTRAINT `binder_work_cycles_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_ce_files` ADD CONSTRAINT `binder_ce_files_progress_id_fkey` FOREIGN KEY (`progress_id`) REFERENCES `binder_ce_progress`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_guardians` ADD CONSTRAINT `binder_guardians_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_guardian_invites` ADD CONSTRAINT `binder_guardian_invites_guardian_id_fkey` FOREIGN KEY (`guardian_id`) REFERENCES `binder_guardians`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_data_requests` ADD CONSTRAINT `binder_data_requests_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_consents` ADD CONSTRAINT `binder_consents_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_screening_members` ADD CONSTRAINT `binder_screening_members_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `binder_screening_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_mlcat_results` ADD CONSTRAINT `binder_mlcat_results_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_referrals` ADD CONSTRAINT `binder_referrals_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_plans` ADD CONSTRAINT `binder_plans_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_plan_goals` ADD CONSTRAINT `binder_plan_goals_plan_id_fkey` FOREIGN KEY (`plan_id`) REFERENCES `binder_plans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_plan_checks` ADD CONSTRAINT `binder_plan_checks_goal_id_fkey` FOREIGN KEY (`goal_id`) REFERENCES `binder_plan_goals`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_evidence` ADD CONSTRAINT `binder_evidence_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_story_replies` ADD CONSTRAINT `binder_story_replies_evidence_id_fkey` FOREIGN KEY (`evidence_id`) REFERENCES `binder_evidence`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_concerns` ADD CONSTRAINT `binder_concerns_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_concern_additions` ADD CONSTRAINT `binder_concern_additions_concern_id_fkey` FOREIGN KEY (`concern_id`) REFERENCES `binder_concerns`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_concern_receipts` ADD CONSTRAINT `binder_concern_receipts_concern_id_fkey` FOREIGN KEY (`concern_id`) REFERENCES `binder_concerns`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_records` ADD CONSTRAINT `binder_records_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_record_actions` ADD CONSTRAINT `binder_record_actions_record_id_fkey` FOREIGN KEY (`record_id`) REFERENCES `binder_records`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_shares` ADD CONSTRAINT `binder_shares_record_id_fkey` FOREIGN KEY (`record_id`) REFERENCES `binder_records`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_flags` ADD CONSTRAINT `binder_flags_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_strategies` ADD CONSTRAINT `binder_strategies_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_checkin_plans` ADD CONSTRAINT `binder_checkin_plans_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_guidance_messages` ADD CONSTRAINT `binder_guidance_messages_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_home_context` ADD CONSTRAINT `binder_home_context_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_profiles` ADD CONSTRAINT `binder_profiles_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_review_meetings` ADD CONSTRAINT `binder_review_meetings_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_checkins` ADD CONSTRAINT `binder_checkins_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_goals` ADD CONSTRAINT `binder_goals_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_peer_feedback` ADD CONSTRAINT `binder_peer_feedback_from_learner_id_fkey` FOREIGN KEY (`from_learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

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
ALTER TABLE `binder_observations` ADD CONSTRAINT `binder_observations_class_note_id_fkey` FOREIGN KEY (`class_note_id`) REFERENCES `binder_class_notes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_dimension_scores` ADD CONSTRAINT `binder_dimension_scores_learner_id_fkey` FOREIGN KEY (`learner_id`) REFERENCES `binder_learners`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `binder_dimension_scores` ADD CONSTRAINT `binder_dimension_scores_term_id_fkey` FOREIGN KEY (`term_id`) REFERENCES `binder_terms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_access_permissions` ADD CONSTRAINT `security_access_permissions_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `security_permissions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_access_permissions` ADD CONSTRAINT `security_access_permissions_route_id_fkey` FOREIGN KEY (`route_id`) REFERENCES `security_routes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_access_permissions` ADD CONSTRAINT `security_access_permissions_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_permissions` ADD CONSTRAINT `security_permissions_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_roles` ADD CONSTRAINT `security_roles_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `security_groups`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_roles` ADD CONSTRAINT `security_roles_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_group_roles` ADD CONSTRAINT `user_group_roles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_group_roles` ADD CONSTRAINT `user_group_roles_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `security_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_group_roles` ADD CONSTRAINT `user_group_roles_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `security_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_group_roles` ADD CONSTRAINT `user_group_roles_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `security_permissions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_company_roles` ADD CONSTRAINT `user_company_roles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_company_roles` ADD CONSTRAINT `user_company_roles_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_company_roles` ADD CONSTRAINT `user_company_roles_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `security_roles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_company_roles` ADD CONSTRAINT `user_company_roles_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `security_permissions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `member_branches` ADD CONSTRAINT `member_branches_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `user_company_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `member_branches` ADD CONSTRAINT `member_branches_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_routes` ADD CONSTRAINT `security_routes_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `security_groups`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_routes` ADD CONSTRAINT `security_routes_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `security_routes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_users` ADD CONSTRAINT `security_users_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `security_roles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_users` ADD CONSTRAINT `security_users_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `security_permissions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `branches` ADD CONSTRAINT `branches_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `role_branches` ADD CONSTRAINT `role_branches_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `security_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `role_branches` ADD CONSTRAINT `role_branches_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `companies` ADD CONSTRAINT `companies_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `security_users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `departments` ADD CONSTRAINT `departments_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `departments` ADD CONSTRAINT `departments_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `departments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `locations` ADD CONSTRAINT `locations_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `locations` ADD CONSTRAINT `locations_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `locations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `event_deliveries` ADD CONSTRAINT `event_deliveries_event_id_fkey` FOREIGN KEY (`event_id`) REFERENCES `domain_events`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

