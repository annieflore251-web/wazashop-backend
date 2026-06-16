-- AlterTable
ALTER TABLE `product` ADD COLUMN `isArchived` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `isAvailable` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `lastRestockedAt` DATETIME(3) NULL,
    ADD COLUMN `restockThreshold` INTEGER NOT NULL DEFAULT 5;
