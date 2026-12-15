-- Therapy batch 6 (families): guardian invites, the family feed, form templates and signed form requests, document requests to guardians.

-- AlterTable
ALTER TABLE `therapy_document_requests` ADD COLUMN `requested_from_guardian_id` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `therapy_guardian_invites` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `guardian_id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(64) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `invited_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `therapy_guardian_invites_code_key`(`code`),
    INDEX `therapy_guardian_invites_guardian_id_idx`(`guardian_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_family_posts` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `parent_id` VARCHAR(191) NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `author_kind` VARCHAR(10) NOT NULL,
    `body` TEXT NOT NULL,
    `document_ids` JSON NULL,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `therapy_family_posts_student_id_created_at_idx`(`student_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_form_templates` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `fields` JSON NOT NULL,
    `requires_signature` BOOLEAN NOT NULL DEFAULT true,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `therapy_form_templates_company_id_idx`(`company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_form_requests` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `template_id` VARCHAR(191) NULL,
    `guardian_id` VARCHAR(191) NULL,
    `title` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `fields` JSON NOT NULL,
    `requires_signature` BOOLEAN NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'sent',
    `due_date` DATE NULL,
    `answers` JSON NULL,
    `signed_name` VARCHAR(200) NULL,
    `signed_at` DATETIME(3) NULL,
    `signed_ip` VARCHAR(50) NULL,
    `signed_user_agent` VARCHAR(300) NULL,
    `content_sha256` CHAR(64) NULL,
    `completed_by_id` VARCHAR(191) NULL,
    `sent_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `therapy_form_requests_company_id_student_id_idx`(`company_id`, `student_id`),
    INDEX `therapy_form_requests_guardian_id_status_idx`(`guardian_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `therapy_document_requests` ADD CONSTRAINT `therapy_document_requests_requested_from_guardian_id_fkey` FOREIGN KEY (`requested_from_guardian_id`) REFERENCES `therapy_guardians`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_guardian_invites` ADD CONSTRAINT `therapy_guardian_invites_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_guardian_invites` ADD CONSTRAINT `therapy_guardian_invites_guardian_id_fkey` FOREIGN KEY (`guardian_id`) REFERENCES `therapy_guardians`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_family_posts` ADD CONSTRAINT `therapy_family_posts_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_family_posts` ADD CONSTRAINT `therapy_family_posts_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `therapy_family_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_form_requests` ADD CONSTRAINT `therapy_form_requests_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_form_requests` ADD CONSTRAINT `therapy_form_requests_template_id_fkey` FOREIGN KEY (`template_id`) REFERENCES `therapy_form_templates`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_form_requests` ADD CONSTRAINT `therapy_form_requests_guardian_id_fkey` FOREIGN KEY (`guardian_id`) REFERENCES `therapy_guardians`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
