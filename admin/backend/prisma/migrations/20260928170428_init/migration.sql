-- CreateTable
CREATE TABLE `email_otp_codes` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `otp_code` VARCHAR(10) NOT NULL,
    `purpose` ENUM('signup', 'password_reset', 'email_change') NOT NULL DEFAULT 'signup',
    `is_used` BOOLEAN NOT NULL DEFAULT false,
    `expires_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `verified_at` DATETIME(3) NULL,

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

    INDEX `security_permissions_company_id_idx`(`company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_permission_roles` (
    `id` VARCHAR(191) NOT NULL,
    `permission_id` VARCHAR(191) NULL,
    `role_id` VARCHAR(191) NULL,
    `is_default` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `security_permission_roles_permission_id_role_id_key`(`permission_id`, `role_id`),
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

    INDEX `security_roles_company_id_idx`(`company_id`),
    PRIMARY KEY (`id`)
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
CREATE TABLE `profile_access_permissions` (
    `id` VARCHAR(191) NOT NULL,
    `permission_id` VARCHAR(191) NULL,
    `route_id` VARCHAR(191) NULL,
    `can_create` BOOLEAN NOT NULL DEFAULT false,
    `can_read` BOOLEAN NOT NULL DEFAULT true,
    `can_update` BOOLEAN NOT NULL DEFAULT false,
    `can_delete` BOOLEAN NOT NULL DEFAULT false,
    `can_archive` BOOLEAN NOT NULL DEFAULT false,
    `is_paid` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `profile_access_permissions_permission_id_route_id_key`(`permission_id`, `route_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `profile_permissions` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(200) NULL,
    `hierarchy_rank` DECIMAL(3, 0) NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `profile_permission_roles` (
    `id` VARCHAR(191) NOT NULL,
    `permission_id` VARCHAR(191) NULL,
    `role_id` VARCHAR(191) NULL,

    UNIQUE INDEX `profile_permission_roles_permission_id_role_id_key`(`permission_id`, `role_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `profile_roles` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NULL,
    `name` VARCHAR(100) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `profile_routes` (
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
CREATE TABLE `security_login_attempts` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `email` VARCHAR(200) NOT NULL,
    `ip_address` VARCHAR(100) NULL,
    `is_success` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_login_locks` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `email` VARCHAR(200) NOT NULL,
    `locked_until` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_logins` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `session_token` VARCHAR(100) NULL,
    `ip_address` VARCHAR(50) NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_user_password_resets` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `email` VARCHAR(100) NULL,
    `reset_token` VARCHAR(100) NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `is_active` SMALLINT NULL DEFAULT 1,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_users` (
    `id` VARCHAR(191) NOT NULL,
    `session_token` VARCHAR(100) NULL,
    `username` VARCHAR(100) NOT NULL,
    `email` VARCHAR(200) NOT NULL,
    `mobile_number` VARCHAR(100) NULL,
    `password` VARCHAR(100) NULL,
    `first_name` VARCHAR(100) NOT NULL,
    `middle_name` VARCHAR(100) NULL,
    `last_name` VARCHAR(100) NOT NULL,
    `suffix_id` VARCHAR(191) NULL,
    `profile_image_path` VARCHAR(200) NULL,
    `bio` TEXT NULL,
    `location` VARCHAR(200) NULL,
    `company` VARCHAR(200) NULL,
    `blog` VARCHAR(200) NULL,
    `role_id` VARCHAR(191) NULL,
    `permission_id` VARCHAR(191) NULL,
    `profile_role_id` VARCHAR(191) NULL,
    `profile_permission_id` VARCHAR(191) NULL,
    `is_active` INTEGER NULL DEFAULT 1,
    `email_verified` BOOLEAN NOT NULL DEFAULT false,
    `external_key` VARCHAR(200) NULL,
    `two_fa_enabled` BOOLEAN NOT NULL DEFAULT false,
    `two_fa_method` VARCHAR(20) NULL,
    `totp_secret` VARCHAR(100) NULL,
    `totp_verified` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `security_users_email_key`(`email`),
    UNIQUE INDEX `security_users_external_key_key`(`external_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_trusted_ips` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `ip_address` VARCHAR(50) NOT NULL,
    `label` VARCHAR(100) NULL,
    `last_seen` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `user_trusted_ips_user_id_ip_address_key`(`user_id`, `ip_address`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `two_fa_challenges` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(10) NOT NULL,
    `purpose` VARCHAR(20) NOT NULL DEFAULT 'login',
    `is_used` BOOLEAN NOT NULL DEFAULT false,
    `expires_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `captcha_providers` (
    `id` VARCHAR(191) NOT NULL,
    `provider` ENUM('cloudflare_turnstile', 'hcaptcha', 'altcha', 'google_recaptcha') NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NULL,

    UNIQUE INDEX `captcha_providers_provider_key`(`provider`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `oauth_providers` (
    `id` VARCHAR(191) NOT NULL,
    `provider` ENUM('google', 'github', 'facebook', 'apple') NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NULL,

    UNIQUE INDEX `oauth_providers_provider_key`(`provider`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `oauth_accounts` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `provider` ENUM('google', 'github', 'facebook', 'apple') NOT NULL,
    `provider_id` VARCHAR(200) NOT NULL,
    `access_token` TEXT NULL,
    `refresh_token` TEXT NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NULL,

    UNIQUE INDEX `oauth_accounts_provider_provider_id_key`(`provider`, `provider_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_visits` (
    `id` VARCHAR(191) NOT NULL,
    `ip_address` VARCHAR(50) NULL,
    `visit_token` VARCHAR(100) NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `application_forms` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NULL,
    `role_id` VARCHAR(191) NULL,
    `permission_id` VARCHAR(191) NULL,
    `status` ENUM('approved', 'pending', 'cancelled', 'revoked') NOT NULL DEFAULT 'pending',
    `submitted_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NULL,
    `company_id` VARCHAR(191) NULL,
    `invite_id` VARCHAR(191) NULL,

    UNIQUE INDEX `application_forms_user_id_key`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_userinfoslocation` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `address` VARCHAR(255) NULL,
    `city` VARCHAR(100) NULL,
    `state` VARCHAR(100) NULL,
    `country` VARCHAR(100) NULL,
    `postal_code` VARCHAR(20) NULL,
    `latitude` DECIMAL(10, 7) NULL,
    `longitude` DECIMAL(10, 7) NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NULL,

    UNIQUE INDEX `security_userinfoslocation_user_id_key`(`user_id`),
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

    INDEX `domain_events_published_at_idx`(`published_at`),
    INDEX `domain_events_type_idx`(`type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `integration_providers` (
    `id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `provider` VARCHAR(50) NOT NULL,
    `display_name` VARCHAR(100) NOT NULL,
    `credentials` JSON NULL,
    `config` JSON NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT false,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `integration_providers_kind_provider_key`(`kind`, `provider`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customer_service_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `chat_id` VARCHAR(191) NOT NULL,
    `admin_id` VARCHAR(191) NULL,
    `role_id` VARCHAR(191) NULL,
    `assigned_by` VARCHAR(191) NULL,
    `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
    `assigned_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `unassigned_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customer_service_chats` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `status` ENUM('open', 'closed', 'resolved') NOT NULL DEFAULT 'open',
    `subject` VARCHAR(191) NULL,
    `last_message_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NULL,

    UNIQUE INDEX `customer_service_chats_user_id_key`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customer_service_messages` (
    `id` VARCHAR(191) NOT NULL,
    `chat_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `content` TEXT NOT NULL,
    `is_read` BOOLEAN NOT NULL DEFAULT false,
    `read_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customer_service_tickets` (
    `id` VARCHAR(191) NOT NULL,
    `chat_id` VARCHAR(191) NOT NULL,
    `role_id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `status` ENUM('open', 'in_progress', 'resolved', 'closed') NOT NULL DEFAULT 'open',
    `created_by` VARCHAR(191) NOT NULL,
    `ai_enabled` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `auth_policies` (
    `id` VARCHAR(191) NOT NULL DEFAULT 'singleton',
    `max_login_attempts` INTEGER NOT NULL DEFAULT 5,
    `lockout_minutes` INTEGER NOT NULL DEFAULT 15,
    `session_hours` INTEGER NOT NULL DEFAULT 168,
    `allow_signup` BOOLEAN NOT NULL DEFAULT true,
    `updated_at` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `system_notifications` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(255) NULL,
    `message` TEXT NULL,
    `type` VARCHAR(20) NULL DEFAULT 'info',
    `url` VARCHAR(500) NULL,
    `scope` VARCHAR(20) NULL DEFAULT 'all',
    `target_user_id` VARCHAR(191) NULL,
    `target_group_id` JSON NULL,
    `target_role_id` JSON NULL,
    `data` JSON NULL,
    `created_by` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notification_reads` (
    `id` VARCHAR(191) NOT NULL,
    `notification_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `is_read` BOOLEAN NOT NULL DEFAULT true,
    `is_archived` BOOLEAN NOT NULL DEFAULT false,
    `read_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `notification_reads_notification_id_user_id_key`(`notification_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `branches` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NULL,
    `name` VARCHAR(100) NOT NULL,
    `code` VARCHAR(50) NULL,
    `address` VARCHAR(255) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NULL,

    INDEX `branches_company_id_idx`(`company_id`),
    UNIQUE INDEX `branches_group_id_code_key`(`group_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payments` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'USD',
    `method` ENUM('cash', 'card', 'bank_transfer', 'online') NOT NULL DEFAULT 'cash',
    `status` ENUM('pending', 'paid', 'failed', 'refunded') NOT NULL DEFAULT 'pending',
    `reference` VARCHAR(100) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NULL,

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
CREATE TABLE `announcements` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `content` TEXT NOT NULL,
    `type` VARCHAR(30) NOT NULL DEFAULT 'info',
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `starts_at` DATETIME(3) NULL,
    `ends_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `created_by` VARCHAR(191) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customer_service_settings` (
    `id` VARCHAR(191) NOT NULL DEFAULT 'singleton',
    `view_role_ids` JSON NOT NULL,
    `transfer_role_ids` JSON NOT NULL,
    `created_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` VARCHAR(191) NOT NULL,
    `actor_id` VARCHAR(191) NULL,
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
    INDEX `audit_logs_entity_idx`(`entity`),
    INDEX `audit_logs_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `db_connections` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `branch_id` VARCHAR(191) NULL,
    `name` VARCHAR(100) NOT NULL,
    `group_name` VARCHAR(100) NULL,
    `type` VARCHAR(30) NOT NULL,
    `host` VARCHAR(255) NULL,
    `port` INTEGER NULL,
    `username` VARCHAR(100) NULL,
    `database` VARCHAR(255) NULL,
    `ssl` BOOLEAN NOT NULL DEFAULT false,
    `secret` TEXT NULL,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `db_connections_company_id_branch_id_idx`(`company_id`, `branch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `api_collections` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `branch_id` VARCHAR(191) NULL,
    `name` VARCHAR(100) NOT NULL,
    `mcp_enabled` BOOLEAN NOT NULL DEFAULT false,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `api_collections_company_id_branch_id_idx`(`company_id`, `branch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `api_requests` (
    `id` VARCHAR(191) NOT NULL,
    `collection_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `type` VARCHAR(20) NOT NULL,
    `method` VARCHAR(10) NOT NULL DEFAULT 'GET',
    `url` VARCHAR(2048) NOT NULL,
    `auth` VARCHAR(20) NOT NULL DEFAULT 'none',
    `username` VARCHAR(255) NULL,
    `body_type` VARCHAR(20) NOT NULL DEFAULT 'none',
    `body` MEDIUMTEXT NULL,
    `secret` MEDIUMTEXT NULL,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `api_requests_collection_id_name_key`(`collection_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `db_ai_access` (
    `id` VARCHAR(191) NOT NULL,
    `connection_id` VARCHAR(191) NOT NULL,
    `database` VARCHAR(128) NOT NULL DEFAULT '',
    `table_name` VARCHAR(128) NOT NULL,
    `column_name` VARCHAR(128) NOT NULL DEFAULT '',
    `can_write` BOOLEAN NOT NULL DEFAULT false,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `db_ai_access_connection_id_database_table_name_column_name_key`(`connection_id`, `database`, `table_name`, `column_name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `webhooks` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `branch_id` VARCHAR(191) NULL,
    `name` VARCHAR(100) NOT NULL,
    `token` VARCHAR(64) NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `steps` MEDIUMTEXT NOT NULL,
    `response_status` INTEGER NOT NULL DEFAULT 200,
    `response_type` VARCHAR(100) NOT NULL DEFAULT 'application/json',
    `response_body` MEDIUMTEXT NULL,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `webhooks_token_key`(`token`),
    INDEX `webhooks_company_id_branch_id_idx`(`company_id`, `branch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `webhook_calls` (
    `id` VARCHAR(191) NOT NULL,
    `webhook_id` VARCHAR(191) NOT NULL,
    `method` VARCHAR(10) NOT NULL,
    `url` VARCHAR(2048) NOT NULL,
    `ip` VARCHAR(64) NULL,
    `headers` TEXT NOT NULL,
    `body` MEDIUMTEXT NULL,
    `status` INTEGER NOT NULL,
    `response` MEDIUMTEXT NULL,
    `steps` MEDIUMTEXT NOT NULL,
    `error` VARCHAR(500) NULL,
    `ms` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `webhook_calls_webhook_id_created_at_idx`(`webhook_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `event_streams` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `branch_id` VARCHAR(191) NULL,
    `name` VARCHAR(100) NOT NULL,
    `token` VARCHAR(64) NOT NULL,
    `publish_key` VARCHAR(64) NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `event_streams_token_key`(`token`),
    INDEX `event_streams_company_id_branch_id_idx`(`company_id`, `branch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_provider_connections` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NULL,
    `provider` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `base_url` VARCHAR(500) NULL,
    `credentials` TEXT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `status` VARCHAR(20) NOT NULL DEFAULT 'untested',
    `status_message` TEXT NULL,
    `models` JSON NULL,
    `disabled_models` JSON NULL,
    `tested_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `ai_provider_connections_company_id_provider_idx`(`company_id`, `provider`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_combos` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NULL,
    `slug` VARCHAR(60) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `description` TEXT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `root` JSON NOT NULL,
    `memory_minutes` INTEGER NOT NULL DEFAULT 0,
    `facts_enabled` BOOLEAN NOT NULL DEFAULT false,
    `is_chat` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ai_combos_company_id_slug_key`(`company_id`, `slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_memories` (
    `id` VARCHAR(191) NOT NULL,
    `combo_id` VARCHAR(191) NOT NULL,
    `session` VARCHAR(100) NOT NULL,
    `role` VARCHAR(10) NOT NULL,
    `text` MEDIUMTEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ai_memories_combo_id_session_created_at_idx`(`combo_id`, `session`, `created_at`),
    INDEX `ai_memories_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_fact_settings` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NULL,
    `combo_id` VARCHAR(191) NULL,
    `embed_connection_id` VARCHAR(191) NULL,
    `embed_model` VARCHAR(200) NULL,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `ai_fact_settings_company_id_idx`(`company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_skills` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NULL,
    `source` VARCHAR(200) NOT NULL,
    `skill_id` VARCHAR(100) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `description` TEXT NOT NULL,
    `body` MEDIUMTEXT NOT NULL,
    `path` VARCHAR(300) NOT NULL,
    `extra_files` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ai_skills_company_id_source_skill_id_key`(`company_id`, `source`, `skill_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_api_keys` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NULL,
    `branch_id` VARCHAR(191) NULL,
    `name` VARCHAR(100) NOT NULL,
    `secret_hash` VARCHAR(64) NOT NULL,
    `key_hint` VARCHAR(10) NOT NULL,
    `usage_plan_id` VARCHAR(191) NULL,
    `first_used_at` DATETIME(3) NULL,
    `app_url` VARCHAR(2048) NULL,
    `routes` JSON NOT NULL,
    `tools_path` VARCHAR(200) NULL,
    `app_secret` TEXT NULL,
    `health_path` VARCHAR(200) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ai_api_keys_company_id_branch_id_idx`(`company_id`, `branch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_usage_plans` (
    `id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NULL,
    `name` VARCHAR(100) NOT NULL,
    `limits` JSON NOT NULL,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `stripe_price_id` VARCHAR(100) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ai_usage_plans_company_id_name_key`(`company_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_redeem_codes` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(20) NOT NULL,
    `usage_plan_id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NULL,
    `redeemed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ai_redeem_codes_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_api_usage` (
    `id` VARCHAR(191) NOT NULL,
    `api_key_id` VARCHAR(191) NOT NULL,
    `combo_id` VARCHAR(191) NOT NULL,
    `tokens` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ai_api_usage_api_key_id_combo_id_created_at_idx`(`api_key_id`, `combo_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `app_health` (
    `api_key_id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'unknown',
    `last_report_at` DATETIME(3) NULL,
    `checked_at` DATETIME(3) NULL,
    `fails` INTEGER NOT NULL DEFAULT 0,
    `down_since` DATETIME(3) NULL,
    `daily_at` DATETIME(3) NULL,
    `env` JSON NULL,

    INDEX `app_health_company_id_idx`(`company_id`),
    PRIMARY KEY (`api_key_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `app_metrics` (
    `id` VARCHAR(191) NOT NULL,
    `api_key_id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `at` DATETIME(3) NOT NULL,
    `requests` INTEGER NOT NULL DEFAULT 0,
    `s2xx` INTEGER NOT NULL DEFAULT 0,
    `s3xx` INTEGER NOT NULL DEFAULT 0,
    `s4xx` INTEGER NOT NULL DEFAULT 0,
    `s5xx` INTEGER NOT NULL DEFAULT 0,
    `p50_ms` INTEGER NOT NULL DEFAULT 0,
    `p95_ms` INTEGER NOT NULL DEFAULT 0,
    `max_ms` INTEGER NOT NULL DEFAULT 0,
    `errors` INTEGER NOT NULL DEFAULT 0,
    `security` INTEGER NOT NULL DEFAULT 0,
    `memory_mb` DOUBLE NULL,
    `load` DOUBLE NULL,
    `load5` DOUBLE NULL,
    `load15` DOUBLE NULL,
    `disk_free_pct` DOUBLE NULL,
    `cpu_pct` DOUBLE NULL,
    `mem_pct` DOUBLE NULL,
    `mem_total_mb` DOUBLE NULL,
    `net_rx_bps` DOUBLE NULL,
    `net_tx_bps` DOUBLE NULL,
    `uptime_s` INTEGER NULL,

    INDEX `app_metrics_company_id_at_idx`(`company_id`, `at`),
    UNIQUE INDEX `app_metrics_api_key_id_at_key`(`api_key_id`, `at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `app_routes` (
    `id` VARCHAR(191) NOT NULL,
    `api_key_id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `at` DATETIME(3) NOT NULL,
    `route` VARCHAR(170) NOT NULL,
    `requests` INTEGER NOT NULL DEFAULT 0,
    `errors` INTEGER NOT NULL DEFAULT 0,
    `p50_ms` INTEGER NOT NULL DEFAULT 0,
    `p95_ms` INTEGER NOT NULL DEFAULT 0,
    `max_ms` INTEGER NOT NULL DEFAULT 0,
    `last_at` DATETIME(3) NOT NULL,

    INDEX `app_routes_company_id_at_idx`(`company_id`, `at`),
    UNIQUE INDEX `app_routes_api_key_id_at_route_key`(`api_key_id`, `at`, `route`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `app_issues` (
    `id` VARCHAR(191) NOT NULL,
    `api_key_id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `fingerprint` VARCHAR(64) NOT NULL,
    `title` VARCHAR(300) NOT NULL,
    `detail` JSON NULL,
    `count` INTEGER NOT NULL DEFAULT 0,
    `first_at` DATETIME(3) NOT NULL,
    `last_at` DATETIME(3) NOT NULL,

    INDEX `app_issues_company_id_last_at_idx`(`company_id`, `last_at`),
    UNIQUE INDEX `app_issues_api_key_id_fingerprint_key`(`api_key_id`, `fingerprint`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `app_incidents` (
    `id` VARCHAR(191) NOT NULL,
    `api_key_id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `severity` VARCHAR(10) NOT NULL,
    `title` VARCHAR(300) NOT NULL,
    `summary` TEXT NULL,
    `data` JSON NULL,
    `dedupe` VARCHAR(100) NOT NULL,
    `opened_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `resolved_at` DATETIME(3) NULL,

    INDEX `app_incidents_api_key_id_resolved_at_idx`(`api_key_id`, `resolved_at`),
    INDEX `app_incidents_company_id_opened_at_idx`(`company_id`, `opened_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `infra_snapshots` (
    `id` VARCHAR(191) NOT NULL,
    `api_key_id` VARCHAR(191) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `source` VARCHAR(100) NOT NULL,
    `platform` VARCHAR(20) NOT NULL,
    `interval` INTEGER NOT NULL DEFAULT 60,
    `data` JSON NOT NULL,
    `prev` JSON NULL,
    `at` DATETIME(3) NOT NULL,

    INDEX `infra_snapshots_company_id_idx`(`company_id`),
    UNIQUE INDEX `infra_snapshots_api_key_id_source_key`(`api_key_id`, `source`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `session_usage` (
    `id` VARCHAR(191) NOT NULL,
    `api_key_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(100) NOT NULL,
    `feature` VARCHAR(20) NOT NULL,
    `day` VARCHAR(10) NOT NULL,
    `count` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `session_usage_api_key_id_user_id_feature_day_key`(`api_key_id`, `user_id`, `feature`, `day`),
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
CREATE TABLE `company_invites` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `company_id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NULL,
    `role_id` VARCHAR(191) NULL,
    `permission_id` VARCHAR(191) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `note` VARCHAR(150) NULL,
    `email` VARCHAR(200) NULL,
    `max_uses` INTEGER NULL,
    `use_count` INTEGER NOT NULL DEFAULT 0,
    `expires_at` DATETIME(3) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `company_invites_code_key`(`code`),
    INDEX `company_invites_company_id_idx`(`company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `security_access_permissions` ADD CONSTRAINT `security_access_permissions_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `security_permissions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_access_permissions` ADD CONSTRAINT `security_access_permissions_route_id_fkey` FOREIGN KEY (`route_id`) REFERENCES `security_routes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_access_permissions` ADD CONSTRAINT `security_access_permissions_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_permissions` ADD CONSTRAINT `security_permissions_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_permission_roles` ADD CONSTRAINT `security_permission_roles_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `security_permissions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_permission_roles` ADD CONSTRAINT `security_permission_roles_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `security_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_roles` ADD CONSTRAINT `security_roles_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `security_groups`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_roles` ADD CONSTRAINT `security_roles_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_company_roles` ADD CONSTRAINT `user_company_roles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_company_roles` ADD CONSTRAINT `user_company_roles_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_company_roles` ADD CONSTRAINT `user_company_roles_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `security_roles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_company_roles` ADD CONSTRAINT `user_company_roles_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `security_permissions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_routes` ADD CONSTRAINT `security_routes_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `security_groups`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_routes` ADD CONSTRAINT `security_routes_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `security_routes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_access_permissions` ADD CONSTRAINT `profile_access_permissions_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `profile_permissions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_access_permissions` ADD CONSTRAINT `profile_access_permissions_route_id_fkey` FOREIGN KEY (`route_id`) REFERENCES `profile_routes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_permission_roles` ADD CONSTRAINT `profile_permission_roles_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `profile_permissions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_permission_roles` ADD CONSTRAINT `profile_permission_roles_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `profile_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_roles` ADD CONSTRAINT `profile_roles_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `security_groups`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_routes` ADD CONSTRAINT `profile_routes_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `security_groups`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_routes` ADD CONSTRAINT `profile_routes_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `profile_routes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_user_password_resets` ADD CONSTRAINT `security_user_password_resets_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_users` ADD CONSTRAINT `security_users_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `security_roles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_users` ADD CONSTRAINT `security_users_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `security_permissions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_users` ADD CONSTRAINT `security_users_profile_role_id_fkey` FOREIGN KEY (`profile_role_id`) REFERENCES `profile_roles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_users` ADD CONSTRAINT `security_users_profile_permission_id_fkey` FOREIGN KEY (`profile_permission_id`) REFERENCES `profile_permissions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_trusted_ips` ADD CONSTRAINT `user_trusted_ips_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `two_fa_challenges` ADD CONSTRAINT `two_fa_challenges_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `oauth_accounts` ADD CONSTRAINT `oauth_accounts_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `application_forms` ADD CONSTRAINT `application_forms_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `application_forms` ADD CONSTRAINT `application_forms_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `security_groups`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `application_forms` ADD CONSTRAINT `application_forms_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `security_roles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `application_forms` ADD CONSTRAINT `application_forms_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `security_permissions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `security_userinfoslocation` ADD CONSTRAINT `security_userinfoslocation_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_service_assignments` ADD CONSTRAINT `customer_service_assignments_chat_id_fkey` FOREIGN KEY (`chat_id`) REFERENCES `customer_service_chats`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_service_assignments` ADD CONSTRAINT `customer_service_assignments_admin_id_fkey` FOREIGN KEY (`admin_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_service_assignments` ADD CONSTRAINT `customer_service_assignments_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `security_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_service_assignments` ADD CONSTRAINT `customer_service_assignments_assigned_by_fkey` FOREIGN KEY (`assigned_by`) REFERENCES `security_users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_service_chats` ADD CONSTRAINT `customer_service_chats_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_service_messages` ADD CONSTRAINT `customer_service_messages_chat_id_fkey` FOREIGN KEY (`chat_id`) REFERENCES `customer_service_chats`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_service_messages` ADD CONSTRAINT `customer_service_messages_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_service_tickets` ADD CONSTRAINT `customer_service_tickets_chat_id_fkey` FOREIGN KEY (`chat_id`) REFERENCES `customer_service_chats`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_service_tickets` ADD CONSTRAINT `customer_service_tickets_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `security_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_service_tickets` ADD CONSTRAINT `customer_service_tickets_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notification_reads` ADD CONSTRAINT `notification_reads_notification_id_fkey` FOREIGN KEY (`notification_id`) REFERENCES `system_notifications`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `branches` ADD CONSTRAINT `branches_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `security_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `branches` ADD CONSTRAINT `branches_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `role_branches` ADD CONSTRAINT `role_branches_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `security_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `role_branches` ADD CONSTRAINT `role_branches_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `announcements` ADD CONSTRAINT `announcements_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `security_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `db_connections` ADD CONSTRAINT `db_connections_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `db_connections` ADD CONSTRAINT `db_connections_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `api_collections` ADD CONSTRAINT `api_collections_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `api_collections` ADD CONSTRAINT `api_collections_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `api_requests` ADD CONSTRAINT `api_requests_collection_id_fkey` FOREIGN KEY (`collection_id`) REFERENCES `api_collections`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `db_ai_access` ADD CONSTRAINT `db_ai_access_connection_id_fkey` FOREIGN KEY (`connection_id`) REFERENCES `db_connections`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `webhooks` ADD CONSTRAINT `webhooks_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `webhooks` ADD CONSTRAINT `webhooks_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `webhook_calls` ADD CONSTRAINT `webhook_calls_webhook_id_fkey` FOREIGN KEY (`webhook_id`) REFERENCES `webhooks`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `event_streams` ADD CONSTRAINT `event_streams_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `event_streams` ADD CONSTRAINT `event_streams_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_provider_connections` ADD CONSTRAINT `ai_provider_connections_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_combos` ADD CONSTRAINT `ai_combos_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_memories` ADD CONSTRAINT `ai_memories_combo_id_fkey` FOREIGN KEY (`combo_id`) REFERENCES `ai_combos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_fact_settings` ADD CONSTRAINT `ai_fact_settings_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_skills` ADD CONSTRAINT `ai_skills_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_api_keys` ADD CONSTRAINT `ai_api_keys_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_api_keys` ADD CONSTRAINT `ai_api_keys_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_api_keys` ADD CONSTRAINT `ai_api_keys_usage_plan_id_fkey` FOREIGN KEY (`usage_plan_id`) REFERENCES `ai_usage_plans`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_usage_plans` ADD CONSTRAINT `ai_usage_plans_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_redeem_codes` ADD CONSTRAINT `ai_redeem_codes_usage_plan_id_fkey` FOREIGN KEY (`usage_plan_id`) REFERENCES `ai_usage_plans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_redeem_codes` ADD CONSTRAINT `ai_redeem_codes_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_api_usage` ADD CONSTRAINT `ai_api_usage_api_key_id_fkey` FOREIGN KEY (`api_key_id`) REFERENCES `ai_api_keys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `app_health` ADD CONSTRAINT `app_health_api_key_id_fkey` FOREIGN KEY (`api_key_id`) REFERENCES `ai_api_keys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `app_metrics` ADD CONSTRAINT `app_metrics_api_key_id_fkey` FOREIGN KEY (`api_key_id`) REFERENCES `ai_api_keys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `app_routes` ADD CONSTRAINT `app_routes_api_key_id_fkey` FOREIGN KEY (`api_key_id`) REFERENCES `ai_api_keys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `app_issues` ADD CONSTRAINT `app_issues_api_key_id_fkey` FOREIGN KEY (`api_key_id`) REFERENCES `ai_api_keys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `app_incidents` ADD CONSTRAINT `app_incidents_api_key_id_fkey` FOREIGN KEY (`api_key_id`) REFERENCES `ai_api_keys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `infra_snapshots` ADD CONSTRAINT `infra_snapshots_api_key_id_fkey` FOREIGN KEY (`api_key_id`) REFERENCES `ai_api_keys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `session_usage` ADD CONSTRAINT `session_usage_api_key_id_fkey` FOREIGN KEY (`api_key_id`) REFERENCES `ai_api_keys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `companies` ADD CONSTRAINT `companies_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `security_users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `companies` ADD CONSTRAINT `companies_usage_plan_id_fkey` FOREIGN KEY (`usage_plan_id`) REFERENCES `ai_usage_plans`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `departments` ADD CONSTRAINT `departments_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
