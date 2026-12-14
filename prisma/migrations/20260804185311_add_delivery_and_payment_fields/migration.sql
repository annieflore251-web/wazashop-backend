-- AlterTable
ALTER TABLE `order` ADD COLUMN `delivery_cost` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `delivery_fee_applied` INTEGER NULL,
    ADD COLUMN `delivery_zone` VARCHAR(191) NULL,
    ADD COLUMN `payment_method` VARCHAR(191) NULL DEFAULT 'CASH',
    ADD COLUMN `subtotal` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `shop` ADD COLUMN `delivery_zones` JSON NULL;
