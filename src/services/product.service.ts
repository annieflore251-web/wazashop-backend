// src/services/product.service.ts

import { prisma } from '../lib/prisma';

export class ProductService {
  
  // ==========================================================
  // CREATE PRODUCT
  // ==========================================================
  
  static async createProduct(
    shopId: string,
    title: string,
    pricePublic: number,
    priceFloor: number,
    stock: number,
    mediaUrls: string[],
    globalCategoryId?: string,
    merchantCategoryId?: string,
    attributes: any = {},
    description?: string
  ) {
    if (!Number.isInteger(stock) || stock < 0) {
      throw new Error("Stock must be 0 or greater");
    }

    if (merchantCategoryId) {
      const category = await prisma.merchantCategory.findFirst({
        where: {
          id: merchantCategoryId,
          shop_id: shopId
        }
      });
      
      if (!category) {
        throw new Error("Merchant category not found or does not belong to this shop");
      }
    }

    if (globalCategoryId) {
      const category = await prisma.globalCategory.findUnique({
        where: { id: globalCategoryId }
      });
      
      if (!category) {
        throw new Error("Global category not found");
      }
    }

    const product = await prisma.product.create({
      data: {
        shop_id: shopId,
        title,
        description,
        price_public: pricePublic,
        price_floor: priceFloor,
        stock,
        media_urls: mediaUrls,
        global_category_id: globalCategoryId,
        merchant_category_id: merchantCategoryId,
        attributes,
        isAvailable: stock > 0,
        lastRestockedAt: stock > 0 ? new Date() : null
      }
    });

    if (stock > 0) {
      await prisma.stockHistory.create({
        data: {
          product_id: product.id,
          shop_id: shopId,
          quantity: stock,
          previous_stock: 0,
          new_stock: stock,
          reason: "RESTOCK",
          note: "Initial stock"
        }
      });
    }

    return product;
  }

  // ==========================================================
  // READ PRODUCTS
  // ==========================================================

  static async getProductById(id: string) {
    return prisma.product.findUnique({
      where: { id },
      include: {
        globalCategory: true,
        merchantCategory: true
      }
    });
  }

  static async getProductsByShop(shopId: string) {
    const products = await prisma.product.findMany({
      where: { shop_id: shopId },
      include: {
        globalCategory: true,
        merchantCategory: true
      },
      orderBy: { createdAt: 'desc' }
    });

    return products;
  }

  static async getActiveProductsByShop(shopId: string) {
    const products = await prisma.product.findMany({
      where: {
        shop_id: shopId,
        isArchived: false,
        isAvailable: true,
        stock: { gt: 0 }
      },
      include: {
        globalCategory: true,
        merchantCategory: true
      },
      orderBy: { createdAt: 'desc' }
    });

    return products;
  }

  // ==========================================================
  // ✅ UPDATE PRODUCT - FIXED
  // ==========================================================

  static async updateProduct(
    id: string,
    shopId: string,
    data: any
  ) {
    // 1. Make a copy of the incoming data
    const updateData: any = { ...data };

    // 2. Check that the product belongs to this shop
    const product = await prisma.product.findFirst({
      where: {
        id,
        shop_id: shopId
      }
    });

    if (!product) {
      throw new Error("Produit non trouvé ou n'appartient pas à cette boutique.");
    }

    // 3. Normalize category field names
    if (
      updateData.merchantCategoryId !== undefined &&
      updateData.merchant_category_id === undefined
    ) {
      updateData.merchant_category_id = updateData.merchantCategoryId;
    }

    if (
      updateData.globalCategoryId !== undefined &&
      updateData.global_category_id === undefined
    ) {
      updateData.global_category_id = updateData.globalCategoryId;
    }

    delete updateData.merchantCategoryId;
    delete updateData.globalCategoryId;

    // 4. Validate stock
    if (updateData.stock !== undefined) {
      const stock = Number(updateData.stock);

      if (!Number.isInteger(stock) || stock < 0) {
        throw new Error("Stock must be 0 or greater");
      }

      updateData.stock = stock;
      updateData.isAvailable = stock > 0;
    }

    // 5. Validate merchant category
    if (updateData.merchant_category_id !== undefined) {
      const categoryId = updateData.merchant_category_id;

      if (
        categoryId === null ||
        categoryId === undefined ||
        categoryId === ""
      ) {
        updateData.merchant_category_id = null;
      } else {
        const merchantCategory = await prisma.merchantCategory.findFirst({
          where: {
            id: String(categoryId),
            shop_id: shopId
          }
        });

        if (!merchantCategory) {
          throw new Error(
            "La catégorie du produit n'existe pas ou n'appartient pas à cette boutique."
          );
        }

        updateData.merchant_category_id = merchantCategory.id;
      }
    }

    // 6. Validate global category
    if (updateData.global_category_id !== undefined) {
      const categoryId = updateData.global_category_id;

      if (
        categoryId === null ||
        categoryId === undefined ||
        categoryId === ""
      ) {
        updateData.global_category_id = null;
      } else {
        const globalCategory = await prisma.globalCategory.findUnique({
          where: {
            id: String(categoryId)
          }
        });

        if (!globalCategory) {
          throw new Error(
            "La catégorie globale sélectionnée n'existe pas."
          );
        }

        updateData.global_category_id = globalCategory.id;
      }
    }

    // 7. Prevent frontend from changing ownership
    delete updateData.id;
    delete updateData.shop_id;
    delete updateData.createdAt;
    delete updateData.updatedAt;

    console.log("📝 Updating product:", id);
    console.log("📦 Update data:", updateData);

    const updatedProduct = await prisma.product.update({
      where: { id },
      data: updateData,
      include: {
        globalCategory: true,
        merchantCategory: true
      }
    });

    return updatedProduct;
  }

  // ==========================================================
  // DELETE / ARCHIVE
  // ==========================================================

  static async deleteProduct(id: string, shopId: string) {
    return prisma.product.delete({
      where: { id, shop_id: shopId }
    });
  }

  static async archiveProduct(id: string, shopId: string) {
    return prisma.product.update({
      where: { id, shop_id: shopId },
      data: { isArchived: true }
    });
  }

  static async unarchiveProduct(id: string, shopId: string) {
    return prisma.product.update({
      where: { id, shop_id: shopId },
      data: { isArchived: false }
    });
  }

  static async markAsUnavailable(id: string, shopId: string) {
    return prisma.product.update({
      where: { id, shop_id: shopId },
      data: { isAvailable: false, stock: 0 }
    });
  }

  static async markAsAvailable(id: string, shopId: string) {
    return prisma.product.update({
      where: { id, shop_id: shopId },
      data: { isAvailable: true }
    });
  }

  // ==========================================================
  // STOCK MANAGEMENT
  // ==========================================================

  static async addStock(
    productId: string,
    shopId: string,
    quantity: number,
    reason: string,
    note?: string
  ) {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error("Quantity must be a positive integer");
    }

    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        shop_id: shopId
      }
    });

    if (!product) {
      throw new Error("Product not found");
    }

    const previousStock = product.stock;
    const newStock = previousStock + quantity;

    const updatedProduct = await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: productId },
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

      return updated;
    });

    return updatedProduct;
  }

  static async removeStock(
    productId: string,
    shopId: string,
    quantity: number,
    orderId?: string
  ) {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error("Invalid quantity");
    }

    const result = await prisma.$transaction(async (tx) => {
      const updateResult = await tx.product.updateMany({
        where: {
          id: productId,
          shop_id: shopId,
          stock: {
            gte: quantity
          }
        },
        data: {
          stock: {
            decrement: quantity
          }
        }
      });

      if (updateResult.count === 0) {
        const product = await tx.product.findFirst({
          where: {
            id: productId,
            shop_id: shopId
          },
          select: {
            id: true,
            stock: true,
            title: true
          }
        });

        if (!product) {
          throw new Error("Product not found");
        }

        throw new Error(
          `Stock insuffisant pour "${product.title}". Disponible: ${product.stock}, demandé: ${quantity}`
        );
      }

      const updatedProduct = await tx.product.findUnique({
        where: { id: productId }
      });

      if (!updatedProduct) {
        throw new Error("Product not found");
      }

      const previousStock = updatedProduct.stock + quantity;
      const newStock = updatedProduct.stock;

      await tx.product.update({
        where: { id: productId },
        data: {
          isAvailable: newStock > 0
        }
      });

      await tx.stockHistory.create({
        data: {
          product_id: productId,
          shop_id: shopId,
          quantity: -quantity,
          previous_stock: previousStock,
          new_stock: newStock,
          reason: "ORDER",
          note: orderId ? `Commande: ${orderId}` : undefined
        }
      });

      return updatedProduct;
    });

    return result;
  }

  static async restockProduct(
    id: string,
    shopId: string,
    quantity: number
  ) {
    return this.addStock(
      id,
      shopId,
      quantity,
      "RESTOCK",
      `Réapprovisionnement (${quantity} unités)`
    );
  }

  // ==========================================================
  // STOCK QUERIES
  // ==========================================================

  static async getStockHistory(productId: string, shopId: string) {
    return prisma.stockHistory.findMany({
      where: { product_id: productId, shop_id: shopId },
      orderBy: { createdAt: 'desc' }
    });
  }

  static async getLowStockProducts(shopId: string, threshold: number = 5) {
    return prisma.product.findMany({
      where: {
        shop_id: shopId,
        isArchived: false,
        stock: {
          gt: 0,
          lte: threshold
        }
      },
      include: {
        globalCategory: true
      },
      orderBy: { stock: 'asc' }
    });
  }

  static async getOutOfStockProducts(shopId: string) {
    return prisma.product.findMany({
      where: {
        shop_id: shopId,
        isArchived: false,
        stock: 0
      },
      include: {
        globalCategory: true
      }
    });
  }

  static async getStockSummary(shopId: string) {
    const products = await prisma.product.findMany({
      where: { shop_id: shopId, isArchived: false },
      select: {
        id: true,
        title: true,
        stock: true,
        price_public: true
      }
    });

    const totalProducts = products.length;
    const totalStockValue = products.reduce((sum, p) => sum + (p.stock * p.price_public), 0);
    const lowStockCount = products.filter(p => p.stock > 0 && p.stock <= 5).length;
    const outOfStockCount = products.filter(p => p.stock <= 0).length;

    return {
      totalProducts,
      totalStockValue,
      lowStockCount,
      outOfStockCount,
      products
    };
  }

  static async getStockAlerts(shopId: string) {
    const [lowStock, outOfStock] = await Promise.all([
      this.getLowStockProducts(shopId),
      this.getOutOfStockProducts(shopId)
    ]);

    return {
      lowStock,
      outOfStock,
      totalAlerts: lowStock.length + outOfStock.length
    };
  }

  static async bulkRestock(
    shopId: string,
    updates: Array<{ productId: string; quantity: number; note?: string }>
  ) {
    const results = [];

    for (const update of updates) {
      try {
        const result = await this.addStock(
          update.productId,
          shopId,
          update.quantity,
          "BULK_RESTOCK",
          update.note || "Réapprovisionnement en masse"
        );
        results.push({ success: true, productId: update.productId, result });
      } catch (error: any) {
        results.push({ success: false, productId: update.productId, error: error.message });
      }
    }

    return results;
  }

  // ==========================================================
  // HELPER: Fix invalid merchant categories
  // ==========================================================

  static async findProductsWithInvalidMerchantCategories(shopId: string) {
    const products = await prisma.product.findMany({
      where: {
        shop_id: shopId,
        merchant_category_id: {
          not: null
        }
      },
      select: {
        id: true,
        title: true,
        merchant_category_id: true
      }
    });

    const invalidProducts = [];

    for (const product of products) {
      if (!product.merchant_category_id) continue;

      const category = await prisma.merchantCategory.findFirst({
        where: {
          id: product.merchant_category_id,
          shop_id: shopId
        }
      });

      if (!category) {
        invalidProducts.push(product);
      }
    }

    return invalidProducts;
  }

  static async fixInvalidMerchantCategories(shopId: string) {
    const products = await prisma.product.findMany({
      where: {
        shop_id: shopId,
        merchant_category_id: {
          not: null
        }
      },
      select: {
        id: true,
        title: true,
        merchant_category_id: true
      }
    });

    const fixed = [];

    for (const product of products) {
      if (!product.merchant_category_id) continue;

      const category = await prisma.merchantCategory.findFirst({
        where: {
          id: product.merchant_category_id,
          shop_id: shopId
        }
      });

      if (!category) {
        await prisma.product.update({
          where: {
            id: product.id
          },
          data: {
            merchant_category_id: null
          }
        });

        fixed.push({
          id: product.id,
          title: product.title,
          oldCategory: product.merchant_category_id
        });
      }
    }

    return {
      fixed: fixed.length,
      products: fixed
    };
  }

  static async fixNegativeStock(shopId: string) {
    const products = await prisma.product.findMany({
      where: {
        shop_id: shopId,
        stock: {
          lt: 0
        }
      },
      select: {
        id: true,
        title: true,
        stock: true
      }
    });

    if (products.length === 0) {
      return { fixed: 0, message: "Aucun produit avec stock négatif" };
    }

    const results = [];

    for (const product of products) {
      const updated = await prisma.product.update({
        where: { id: product.id },
        data: {
          stock: 0,
          isAvailable: false
        }
      });

      await prisma.stockHistory.create({
        data: {
          product_id: product.id,
          shop_id: shopId,
          quantity: -product.stock,
          previous_stock: product.stock,
          new_stock: 0,
          reason: "ADJUSTMENT",
          note: `Correction du stock négatif (${product.stock} → 0)`
        }
      });

      results.push({
        id: product.id,
        title: product.title,
        oldStock: product.stock,
        newStock: 0
      });
    }

    return {
      fixed: products.length,
      products: results
    };
  }
}