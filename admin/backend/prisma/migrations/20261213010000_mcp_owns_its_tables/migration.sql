-- DropForeignKey
ALTER TABLE `ai_api_keys` DROP FOREIGN KEY `ai_api_keys_branch_id_fkey`;

-- DropForeignKey
ALTER TABLE `ai_api_keys` DROP FOREIGN KEY `ai_api_keys_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `ai_api_keys` DROP FOREIGN KEY `ai_api_keys_usage_plan_id_fkey`;

-- DropForeignKey
ALTER TABLE `ai_api_usage` DROP FOREIGN KEY `ai_api_usage_api_key_id_fkey`;

-- DropForeignKey
ALTER TABLE `ai_combos` DROP FOREIGN KEY `ai_combos_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `ai_fact_settings` DROP FOREIGN KEY `ai_fact_settings_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `ai_memories` DROP FOREIGN KEY `ai_memories_combo_id_fkey`;

-- DropForeignKey
ALTER TABLE `ai_provider_connections` DROP FOREIGN KEY `ai_provider_connections_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `ai_redeem_codes` DROP FOREIGN KEY `ai_redeem_codes_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `ai_redeem_codes` DROP FOREIGN KEY `ai_redeem_codes_usage_plan_id_fkey`;

-- DropForeignKey
ALTER TABLE `ai_skills` DROP FOREIGN KEY `ai_skills_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `ai_usage_plans` DROP FOREIGN KEY `ai_usage_plans_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `allowed_ips` DROP FOREIGN KEY `allowed_ips_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `api_collections` DROP FOREIGN KEY `api_collections_branch_id_fkey`;

-- DropForeignKey
ALTER TABLE `api_collections` DROP FOREIGN KEY `api_collections_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `api_requests` DROP FOREIGN KEY `api_requests_collection_id_fkey`;

-- DropForeignKey
ALTER TABLE `app_health` DROP FOREIGN KEY `app_health_api_key_id_fkey`;

-- DropForeignKey
ALTER TABLE `app_incidents` DROP FOREIGN KEY `app_incidents_api_key_id_fkey`;

-- DropForeignKey
ALTER TABLE `app_issues` DROP FOREIGN KEY `app_issues_api_key_id_fkey`;

-- DropForeignKey
ALTER TABLE `app_metrics` DROP FOREIGN KEY `app_metrics_api_key_id_fkey`;

-- DropForeignKey
ALTER TABLE `app_routes` DROP FOREIGN KEY `app_routes_api_key_id_fkey`;

-- DropForeignKey
ALTER TABLE `blocked_ips` DROP FOREIGN KEY `blocked_ips_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `companies` DROP FOREIGN KEY `companies_usage_plan_id_fkey`;

-- DropForeignKey
ALTER TABLE `customer_service_assignments` DROP FOREIGN KEY `customer_service_assignments_admin_id_fkey`;

-- DropForeignKey
ALTER TABLE `customer_service_assignments` DROP FOREIGN KEY `customer_service_assignments_assigned_by_fkey`;

-- DropForeignKey
ALTER TABLE `customer_service_assignments` DROP FOREIGN KEY `customer_service_assignments_chat_id_fkey`;

-- DropForeignKey
ALTER TABLE `customer_service_assignments` DROP FOREIGN KEY `customer_service_assignments_role_id_fkey`;

-- DropForeignKey
ALTER TABLE `customer_service_chats` DROP FOREIGN KEY `customer_service_chats_user_id_fkey`;

-- DropForeignKey
ALTER TABLE `customer_service_messages` DROP FOREIGN KEY `customer_service_messages_chat_id_fkey`;

-- DropForeignKey
ALTER TABLE `customer_service_messages` DROP FOREIGN KEY `customer_service_messages_user_id_fkey`;

-- DropForeignKey
ALTER TABLE `customer_service_tickets` DROP FOREIGN KEY `customer_service_tickets_chat_id_fkey`;

-- DropForeignKey
ALTER TABLE `customer_service_tickets` DROP FOREIGN KEY `customer_service_tickets_created_by_fkey`;

-- DropForeignKey
ALTER TABLE `customer_service_tickets` DROP FOREIGN KEY `customer_service_tickets_role_id_fkey`;

-- DropForeignKey
ALTER TABLE `db_ai_access` DROP FOREIGN KEY `db_ai_access_connection_id_fkey`;

-- DropForeignKey
ALTER TABLE `db_connections` DROP FOREIGN KEY `db_connections_branch_id_fkey`;

-- DropForeignKey
ALTER TABLE `db_connections` DROP FOREIGN KEY `db_connections_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `event_streams` DROP FOREIGN KEY `event_streams_branch_id_fkey`;

-- DropForeignKey
ALTER TABLE `event_streams` DROP FOREIGN KEY `event_streams_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `infra_snapshots` DROP FOREIGN KEY `infra_snapshots_api_key_id_fkey`;

-- DropForeignKey
ALTER TABLE `session_usage` DROP FOREIGN KEY `session_usage_api_key_id_fkey`;

-- DropForeignKey
ALTER TABLE `webhook_calls` DROP FOREIGN KEY `webhook_calls_webhook_id_fkey`;

-- DropForeignKey
ALTER TABLE `webhooks` DROP FOREIGN KEY `webhooks_branch_id_fkey`;

-- DropForeignKey
ALTER TABLE `webhooks` DROP FOREIGN KEY `webhooks_company_id_fkey`;

-- DropIndex
DROP INDEX `companies_usage_plan_id_fkey` ON `companies`;

-- DropTable
DROP TABLE `ai_api_keys`;

-- DropTable
DROP TABLE `ai_api_usage`;

-- DropTable
DROP TABLE `ai_combos`;

-- DropTable
DROP TABLE `ai_fact_settings`;

-- DropTable
DROP TABLE `ai_memories`;

-- DropTable
DROP TABLE `ai_provider_connections`;

-- DropTable
DROP TABLE `ai_redeem_codes`;

-- DropTable
DROP TABLE `ai_skills`;

-- DropTable
DROP TABLE `ai_usage_plans`;

-- DropTable
DROP TABLE `allowed_ips`;

-- DropTable
DROP TABLE `api_collections`;

-- DropTable
DROP TABLE `api_requests`;

-- DropTable
DROP TABLE `app_health`;

-- DropTable
DROP TABLE `app_incidents`;

-- DropTable
DROP TABLE `app_issues`;

-- DropTable
DROP TABLE `app_metrics`;

-- DropTable
DROP TABLE `app_routes`;

-- DropTable
DROP TABLE `blocked_ips`;

-- DropTable
DROP TABLE `customer_service_assignments`;

-- DropTable
DROP TABLE `customer_service_chats`;

-- DropTable
DROP TABLE `customer_service_messages`;

-- DropTable
DROP TABLE `customer_service_tickets`;

-- DropTable
DROP TABLE `db_ai_access`;

-- DropTable
DROP TABLE `db_connections`;

-- DropTable
DROP TABLE `event_streams`;

-- DropTable
DROP TABLE `infra_snapshots`;

-- DropTable
DROP TABLE `session_usage`;

-- DropTable
DROP TABLE `webhook_calls`;

-- DropTable
DROP TABLE `webhooks`;

