-- AlterTable
ALTER TABLE `order` ADD COLUMN `client_name` VARCHAR(191) NULL,
    ADD COLUMN `delivery_address` VARCHAR(191) NULL;

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `Shop`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
