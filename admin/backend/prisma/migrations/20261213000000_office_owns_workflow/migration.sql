-- DropForeignKey
ALTER TABLE `workflow_actions` DROP FOREIGN KEY `workflow_actions_instance_id_fkey`;

-- DropForeignKey
ALTER TABLE `workflow_instances` DROP FOREIGN KEY `workflow_instances_definition_id_fkey`;

-- DropForeignKey
ALTER TABLE `workflow_steps` DROP FOREIGN KEY `workflow_steps_definition_id_fkey`;

-- DropTable
DROP TABLE `workflow_actions`;

-- DropTable
DROP TABLE `workflow_definitions`;

-- DropTable
DROP TABLE `workflow_instances`;

-- DropTable
DROP TABLE `workflow_steps`;

