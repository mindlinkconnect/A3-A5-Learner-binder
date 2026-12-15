-- DropForeignKey
ALTER TABLE `ecom_order_lines` DROP FOREIGN KEY `ecom_order_lines_order_id_fkey`;

-- DropForeignKey
ALTER TABLE `rma_lines` DROP FOREIGN KEY `rma_lines_rma_id_fkey`;

-- DropForeignKey
ALTER TABLE `sales_order_lines` DROP FOREIGN KEY `sales_order_lines_order_id_fkey`;

-- DropForeignKey
ALTER TABLE `sales_quotation_lines` DROP FOREIGN KEY `sales_quotation_lines_quotation_id_fkey`;

-- DropForeignKey
ALTER TABLE `shipment_lines` DROP FOREIGN KEY `shipment_lines_order_line_id_fkey`;

-- DropForeignKey
ALTER TABLE `shipment_lines` DROP FOREIGN KEY `shipment_lines_shipment_id_fkey`;

-- DropForeignKey
ALTER TABLE `shipments` DROP FOREIGN KEY `shipments_order_id_fkey`;

-- DropTable
DROP TABLE `carriers`;

-- DropTable
DROP TABLE `crm_activities`;

-- DropTable
DROP TABLE `crm_leads`;

-- DropTable
DROP TABLE `crm_opportunities`;

-- DropTable
DROP TABLE `delivery_runs`;

-- DropTable
DROP TABLE `driver_profiles`;

-- DropTable
DROP TABLE `ecom_listings`;

-- DropTable
DROP TABLE `ecom_order_lines`;

-- DropTable
DROP TABLE `ecom_orders`;

-- DropTable
DROP TABLE `ecom_storefronts`;

-- DropTable
DROP TABLE `rma_lines`;

-- DropTable
DROP TABLE `rma_returns`;

-- DropTable
DROP TABLE `sales_order_lines`;

-- DropTable
DROP TABLE `sales_orders`;

-- DropTable
DROP TABLE `sales_quotation_lines`;

-- DropTable
DROP TABLE `sales_quotations`;

-- DropTable
DROP TABLE `shipment_lines`;

-- DropTable
DROP TABLE `shipments`;

-- DropTable
DROP TABLE `vehicles`;

