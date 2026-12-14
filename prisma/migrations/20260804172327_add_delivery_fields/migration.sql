-- AlterTable
ALTER TABLE `shop` ADD COLUMN `delivery_fee` INTEGER NULL DEFAULT 1500,
    ADD COLUMN `free_delivery_threshold` INTEGER NULL DEFAULT 50000;
