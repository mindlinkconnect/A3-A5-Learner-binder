-- DropForeignKey
ALTER TABLE `pos_cash_movements` DROP FOREIGN KEY `pos_cash_movements_session_id_fkey`;

-- DropForeignKey
ALTER TABLE `pos_modifiers` DROP FOREIGN KEY `pos_modifiers_group_id_fkey`;

-- DropForeignKey
ALTER TABLE `pos_order_line_modifiers` DROP FOREIGN KEY `pos_order_line_modifiers_line_id_fkey`;

-- DropForeignKey
ALTER TABLE `pos_order_lines` DROP FOREIGN KEY `pos_order_lines_order_id_fkey`;

-- DropForeignKey
ALTER TABLE `pos_orders` DROP FOREIGN KEY `pos_orders_session_id_fkey`;

-- DropForeignKey
ALTER TABLE `pos_payments` DROP FOREIGN KEY `pos_payments_order_id_fkey`;

-- DropForeignKey
ALTER TABLE `pos_product_modifier_groups` DROP FOREIGN KEY `pos_product_modifier_groups_group_id_fkey`;

-- DropForeignKey
ALTER TABLE `vision_zones` DROP FOREIGN KEY `vision_zones_camera_id_fkey`;

-- DropTable
DROP TABLE `dining_tables`;

-- DropTable
DROP TABLE `kitchen_stations`;

-- DropTable
DROP TABLE `pos_card_charges`;

-- DropTable
DROP TABLE `pos_card_terminals`;

-- DropTable
DROP TABLE `pos_cash_movements`;

-- DropTable
DROP TABLE `pos_delivery_zones`;

-- DropTable
DROP TABLE `pos_devices`;

-- DropTable
DROP TABLE `pos_driver_locations`;

-- DropTable
DROP TABLE `pos_fiscal_records`;

-- DropTable
DROP TABLE `pos_gift_card_txs`;

-- DropTable
DROP TABLE `pos_gift_cards`;

-- DropTable
DROP TABLE `pos_gl_pending`;

-- DropTable
DROP TABLE `pos_guest_messages`;

-- DropTable
DROP TABLE `pos_loyalty`;

-- DropTable
DROP TABLE `pos_loyalty_txs`;

-- DropTable
DROP TABLE `pos_modifier_groups`;

-- DropTable
DROP TABLE `pos_modifiers`;

-- DropTable
DROP TABLE `pos_order_channels`;

-- DropTable
DROP TABLE `pos_order_line_modifiers`;

-- DropTable
DROP TABLE `pos_order_lines`;

-- DropTable
DROP TABLE `pos_orders`;

-- DropTable
DROP TABLE `pos_payments`;

-- DropTable
DROP TABLE `pos_printers`;

-- DropTable
DROP TABLE `pos_product_modifier_groups`;

-- DropTable
DROP TABLE `pos_reservations`;

-- DropTable
DROP TABLE `pos_sessions`;

-- DropTable
DROP TABLE `table_visits`;

-- DropTable
DROP TABLE `vision_cameras`;

-- DropTable
DROP TABLE `vision_counts`;

-- DropTable
DROP TABLE `vision_hubs`;

-- DropTable
DROP TABLE `vision_zones`;

