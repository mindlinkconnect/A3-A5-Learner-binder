-- Step 6 of database per app: ops owns its tables (tracker_ops). Its products, units, categories, parties,
-- warehouses, recipes, stock levels and lots stay here as copies kept by admin; the rest leave the shared database.
-- DropForeignKey
ALTER TABLE `cycle_count_lines` DROP FOREIGN KEY `cycle_count_lines_count_id_fkey`;

-- DropForeignKey
ALTER TABLE `goods_receipt_lines` DROP FOREIGN KEY `goods_receipt_lines_grn_id_fkey`;

-- DropForeignKey
ALTER TABLE `goods_receipt_lines` DROP FOREIGN KEY `goods_receipt_lines_po_line_id_fkey`;

-- DropForeignKey
ALTER TABLE `goods_receipts` DROP FOREIGN KEY `goods_receipts_po_id_fkey`;

-- DropForeignKey
ALTER TABLE `inv_branch_order_lines` DROP FOREIGN KEY `inv_branch_order_lines_order_id_fkey`;

-- DropForeignKey
ALTER TABLE `product_bundle_items` DROP FOREIGN KEY `product_bundle_items_component_product_id_fkey`;

-- DropForeignKey
ALTER TABLE `product_bundle_items` DROP FOREIGN KEY `product_bundle_items_parent_product_id_fkey`;

-- DropForeignKey
ALTER TABLE `product_variants` DROP FOREIGN KEY `product_variants_product_id_fkey`;

-- DropForeignKey
ALTER TABLE `production_orders` DROP FOREIGN KEY `production_orders_bom_id_fkey`;

-- DropForeignKey
ALTER TABLE `purchase_order_lines` DROP FOREIGN KEY `purchase_order_lines_po_id_fkey`;

-- DropForeignKey
ALTER TABLE `purchase_requisition_lines` DROP FOREIGN KEY `purchase_requisition_lines_requisition_id_fkey`;

-- DropForeignKey
ALTER TABLE `routing_operations` DROP FOREIGN KEY `routing_operations_bom_id_fkey`;

-- DropForeignKey
ALTER TABLE `routing_operations` DROP FOREIGN KEY `routing_operations_work_center_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_adjustment_lines` DROP FOREIGN KEY `stock_adjustment_lines_adjustment_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_transfer_lines` DROP FOREIGN KEY `stock_transfer_lines_transfer_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_waste_lines` DROP FOREIGN KEY `stock_waste_lines_waste_id_fkey`;

-- DropForeignKey
ALTER TABLE `warehouse_bins` DROP FOREIGN KEY `warehouse_bins_shelf_id_fkey`;

-- DropForeignKey
ALTER TABLE `warehouse_racks` DROP FOREIGN KEY `warehouse_racks_zone_id_fkey`;

-- DropForeignKey
ALTER TABLE `warehouse_shelves` DROP FOREIGN KEY `warehouse_shelves_rack_id_fkey`;

-- DropForeignKey
ALTER TABLE `warehouse_zones` DROP FOREIGN KEY `warehouse_zones_warehouse_id_fkey`;

-- DropTable
DROP TABLE `cycle_count_lines`;

-- DropTable
DROP TABLE `cycle_counts`;

-- DropTable
DROP TABLE `goods_receipt_lines`;

-- DropTable
DROP TABLE `goods_receipts`;

-- DropTable
DROP TABLE `inv_branch_order_lines`;

-- DropTable
DROP TABLE `inv_branch_orders`;

-- DropTable
DROP TABLE `inventory_cost_layers`;

-- DropTable
DROP TABLE `inventory_ledger`;

-- DropTable
DROP TABLE `inventory_serials`;

-- DropTable
DROP TABLE `product_bundle_items`;

-- DropTable
DROP TABLE `product_variants`;

-- DropTable
DROP TABLE `production_orders`;

-- DropTable
DROP TABLE `purchase_order_lines`;

-- DropTable
DROP TABLE `purchase_orders`;

-- DropTable
DROP TABLE `purchase_requisition_lines`;

-- DropTable
DROP TABLE `purchase_requisitions`;

-- DropTable
DROP TABLE `qc_inspections`;

-- DropTable
DROP TABLE `routing_operations`;

-- DropTable
DROP TABLE `stock_adjustment_lines`;

-- DropTable
DROP TABLE `stock_adjustments`;

-- DropTable
DROP TABLE `stock_transfer_lines`;

-- DropTable
DROP TABLE `stock_transfers`;

-- DropTable
DROP TABLE `stock_waste_lines`;

-- DropTable
DROP TABLE `stock_wastes`;

-- DropTable
DROP TABLE `supplier_prices`;

-- DropTable
DROP TABLE `warehouse_bins`;

-- DropTable
DROP TABLE `warehouse_racks`;

-- DropTable
DROP TABLE `warehouse_shelves`;

-- DropTable
DROP TABLE `warehouse_zones`;

-- DropTable
DROP TABLE `work_centers`;

