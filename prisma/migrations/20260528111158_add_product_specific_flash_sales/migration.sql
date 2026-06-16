-- AlterTable
ALTER TABLE `flashsale` ADD COLUMN `applyTo` VARCHAR(191) NOT NULL DEFAULT 'all',
    ADD COLUMN `productIds` JSON NOT NULL;
