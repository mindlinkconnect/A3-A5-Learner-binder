-- Admin keeps no copies of other apps' tables any more: finance owns the accounts and tax tables, ops the masters,
-- stock and recipes, office its documents, each in its own database. These were copies; the owners keep the rows.
-- DropForeignKey
ALTER TABLE `bom_lines` DROP FOREIGN KEY `bom_lines_bom_id_fkey`;

-- DropForeignKey
ALTER TABLE `product_categories` DROP FOREIGN KEY `product_categories_parent_id_fkey`;

-- DropForeignKey
ALTER TABLE `products` DROP FOREIGN KEY `products_category_id_fkey`;

-- DropForeignKey
ALTER TABLE `products` DROP FOREIGN KEY `products_uom_id_fkey`;

-- DropForeignKey
ALTER TABLE `tax_rules` DROP FOREIGN KEY `tax_rules_category_id_fkey`;

-- DropForeignKey
ALTER TABLE `tax_rules` DROP FOREIGN KEY `tax_rules_profile_id_fkey`;

-- DropForeignKey
ALTER TABLE `warehouses` DROP FOREIGN KEY `warehouses_company_id_fkey`;

-- DropTable
DROP TABLE `account_mappings`;

-- DropTable
DROP TABLE `accounts`;

-- DropTable
DROP TABLE `bills_of_materials`;

-- DropTable
DROP TABLE `bom_lines`;

-- DropTable
DROP TABLE `customers`;

-- DropTable
DROP TABLE `erp_documents`;

-- DropTable
DROP TABLE `fiscal_periods`;

-- DropTable
DROP TABLE `inventory_lots`;

-- DropTable
DROP TABLE `product_categories`;

-- DropTable
DROP TABLE `products`;

-- DropTable
DROP TABLE `stock_levels`;

-- DropTable
DROP TABLE `suppliers`;

-- DropTable
DROP TABLE `tax_categories`;

-- DropTable
DROP TABLE `tax_profiles`;

-- DropTable
DROP TABLE `tax_rules`;

-- DropTable
DROP TABLE `units_of_measure`;

-- DropTable
DROP TABLE `warehouses`;

