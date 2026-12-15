-- Education Binder, Progress loop (docs/therapy/BINDER.md): learner level, scoring rules, quarters, observations, A3 scores.
ALTER TABLE `therapy_students`
    ADD COLUMN `level_code` VARCHAR(10) NULL,
    ADD COLUMN `grade_label` VARCHAR(50) NULL;

CREATE TABLE `therapy_rule_sets` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL,
    `rules` JSON NOT NULL,
    `note` VARCHAR(500) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `therapy_rule_sets_company_id_version_key`(`company_id`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `therapy_terms` (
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

    UNIQUE INDEX `therapy_terms_company_id_school_year_quarter_key`(`company_id`, `school_year`, `quarter`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `therapy_observations` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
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

    INDEX `therapy_observations_student_id_observed_on_idx`(`student_id`, `observed_on`),
    INDEX `therapy_observations_company_id_observed_on_idx`(`company_id`, `observed_on`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `therapy_dimension_scores` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `term_id` VARCHAR(191) NOT NULL,
    `dimension` VARCHAR(20) NOT NULL,
    `score_pct` DECIMAL(5, 2) NOT NULL,
    `band` VARCHAR(20) NOT NULL,
    `rule_set_version` INTEGER NOT NULL,
    `entries` INTEGER NOT NULL,
    `computed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `therapy_dimension_scores_company_id_term_id_idx`(`company_id`, `term_id`),
    UNIQUE INDEX `therapy_dimension_scores_student_id_term_id_dimension_key`(`student_id`, `term_id`, `dimension`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `therapy_observations` ADD CONSTRAINT `therapy_observations_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `therapy_dimension_scores` ADD CONSTRAINT `therapy_dimension_scores_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `therapy_dimension_scores` ADD CONSTRAINT `therapy_dimension_scores_term_id_fkey` FOREIGN KEY (`term_id`) REFERENCES `therapy_terms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
