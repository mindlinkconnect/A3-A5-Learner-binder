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
    `support` VARCHAR(300) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `binder_lessons_class_id_on_date_idx`(`class_id`, `on_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
