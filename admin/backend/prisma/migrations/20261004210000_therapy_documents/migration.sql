-- Therapy batch 5 (files): documents stored encrypted on disk, and document requests.

-- CreateTable
CREATE TABLE `therapy_documents` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `session_id` VARCHAR(191) NULL,
    `request_id` VARCHAR(191) NULL,
    `document_type` VARCHAR(30) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `file_name` VARCHAR(255) NOT NULL,
    `mime_type` VARCHAR(100) NOT NULL,
    `size` INTEGER NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `storage_key` VARCHAR(255) NOT NULL,
    `scan_status` VARCHAR(20) NOT NULL,
    `shared_with_family` BOOLEAN NOT NULL DEFAULT false,
    `uploaded_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,
    `deleted_by_id` VARCHAR(191) NULL,
    `delete_reason` VARCHAR(500) NULL,

    INDEX `therapy_documents_company_id_student_id_idx`(`company_id`, `student_id`),
    INDEX `therapy_documents_session_id_idx`(`session_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `therapy_document_requests` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `student_id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `document_type` VARCHAR(30) NOT NULL,
    `requested_from_user_id` VARCHAR(191) NULL,
    `due_date` DATE NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'open',
    `requested_by_id` VARCHAR(191) NOT NULL,
    `fulfilled_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `therapy_document_requests_company_id_student_id_idx`(`company_id`, `student_id`),
    INDEX `therapy_document_requests_requested_from_user_id_status_idx`(`requested_from_user_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `therapy_documents` ADD CONSTRAINT `therapy_documents_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_documents` ADD CONSTRAINT `therapy_documents_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `therapy_sessions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_documents` ADD CONSTRAINT `therapy_documents_request_id_fkey` FOREIGN KEY (`request_id`) REFERENCES `therapy_document_requests`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `therapy_document_requests` ADD CONSTRAINT `therapy_document_requests_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `therapy_students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
