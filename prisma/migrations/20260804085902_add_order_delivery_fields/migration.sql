-- AlterTable
ALTER TABLE `order` ADD COLUMN `cancelledAt` DATETIME(3) NULL,
    ADD COLUMN `confirmedAt` DATETIME(3) NULL,
    ADD COLUMN `deliveredAt` DATETIME(3) NULL,
    ADD COLUMN `delivery_agent` VARCHAR(191) NULL,
    ADD COLUMN `delivery_method` VARCHAR(191) NULL,
    ADD COLUMN `delivery_phone` VARCHAR(191) NULL,
    ADD COLUMN `shippedAt` DATETIME(3) NULL;
