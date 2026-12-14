// src/services/stock.service.ts

import { prisma } from '../lib/prisma';

export class StockService {

  /**
   * Reduce stock for an order
   */
  static async reduceStockForOrder(
    productId: string,
    shopId: string,
    quantity: number,
    orderReference: string
  ) {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error('Invalid quantity');
    }

    const updated = await prisma.$transaction(async (tx) => {

      const product = await tx.product.findFirst({
        where: {
          id: productId,
          shop_id: shopId
        },
        select: {
          stock: true,
          title: true,
          restockThreshold: true
        }
      });

      if (!product) {
        throw new Error('Product not found');
      }

      if (product.stock < quantity) {
        throw new Error(
          `Insufficient stock for ${product.title}. Available: ${product.stock}`
        );
      }

      const previousStock = product.stock;
      const newStock = previousStock - quantity;

      // Update product stock
      const updatedProduct = await tx.product.update({
        where: {
          id: productId
        },
        data: {
          stock: newStock,
          isAvailable: newStock > 0
        }
      });

      // Create stock history
      await tx.stockHistory.create({
        data: {
          product_id: productId,
          shop_id: shopId,
          quantity: -quantity,
          previous_stock: previousStock,
          new_stock: newStock,
          reason: 'ORDER',
          note: `Order ${orderReference}`
        }
      });

      return {
        product: updatedProduct,
        previousStock,
        newStock,
        restockThreshold: product.restockThreshold
      };
    });

    // Check low stock after transaction
    await this.checkLowStock(
      productId,
      updated.newStock,
      updated.restockThreshold
    );

    return updated.product;
  }

  /**
   * Check low stock
   *
   * No lowStockAlertSent field is used.
   * Low stock is determined dynamically from:
   * stock <= restockThreshold
   */
  static async checkLowStock(
    productId: string,
    currentStock?: number,
    threshold?: number
  ) {
    const product = await prisma.product.findUnique({
      where: {
        id: productId
      },
      select: {
        title: true,
        stock: true,
        restockThreshold: true,
        shop: {
          select: {
            name: true,
            whatsappBusiness: true
          }
        }
      }
    });

    if (!product) {
      return;
    }

    const stock = currentStock ?? product.stock;
    const restockThreshold = threshold ?? product.restockThreshold;

    // Low stock
    if (stock > 0 && stock <= restockThreshold) {
      console.log(
        `⚠️ LOW STOCK ALERT: ${product.title} has only ${stock} units left!`
      );

      // Future notification logic can be added here.
      // Example:
      // if (product.shop?.whatsappBusiness) {
      //   await sendLowStockAlert(product);
      // }

      return;
    }

    // Out of stock
    if (stock <= 0) {
      console.log(
        `⚠️ OUT OF STOCK: ${product.title} is no longer available.`
      );
    }
  }

  /**
   * Add stock / restock
   */
  static async addStock(
    productId: string,
    shopId: string,
    quantity: number,
    reason: string,
    note?: string
  ) {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error('Quantity must be a positive integer');
    }

    const updated = await prisma.$transaction(async (tx) => {

      const product = await tx.product.findFirst({
        where: {
          id: productId,
          shop_id: shopId
        },
        select: {
          stock: true,
          title: true
        }
      });

      if (!product) {
        throw new Error('Product not found');
      }

      const previousStock = product.stock;
      const newStock = previousStock + quantity;

      const updatedProduct = await tx.product.update({
        where: {
          id: productId
        },
        data: {
          stock: newStock,
          isAvailable: true,
          isArchived: false,
          lastRestockedAt: new Date()
        }
      });

      await tx.stockHistory.create({
        data: {
          product_id: productId,
          shop_id: shopId,
          quantity: quantity,
          previous_stock: previousStock,
          new_stock: newStock,
          reason: reason,
          note: note || null
        }
      });

      return updatedProduct;
    });

    return updated;
  }
}