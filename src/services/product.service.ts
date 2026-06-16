import { prisma } from '../lib/prisma';

export class ProductService {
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
    return prisma.product.create({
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
        attributes
      }
    });
  }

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

  static async updateProduct(
    id: string,
    shopId: string,
    data: any
  ) {
    return prisma.product.update({
      where: { id, shop_id: shopId },
      data
    });
  }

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

  static async restockProduct(id: string, shopId: string, quantity: number) {
    const product = await prisma.product.findFirst({
      where: { id, shop_id: shopId }
    });
    
    if (!product) throw new Error("Product not found");
    
    return prisma.product.update({
      where: { id, shop_id: shopId },
      data: {
        stock: product.stock + quantity,
        isAvailable: true,
        isArchived: false,
        lastRestockedAt: new Date()
      }
    });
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

  static async addStock(productId: string, shopId: string, quantity: number, reason: string, note?: string) {
    const product = await prisma.product.findFirst({
      where: { id: productId, shop_id: shopId }
    });
    
    if (!product) throw new Error("Product not found");
    
    const previousStock = product.stock;
    const newStock = previousStock + quantity;
    
    const updatedProduct = await prisma.product.update({
      where: { id: productId, shop_id: shopId },
      data: { stock: newStock, isAvailable: true, isArchived: false, lastRestockedAt: new Date() }
    });
    
    await prisma.stockHistory.create({
      data: {
        product_id: productId,
        shop_id: shopId,
        quantity,
        previous_stock: previousStock,
        new_stock: newStock,
        reason,
        note
      }
    });
    
    return updatedProduct;
  }

  static async removeStock(productId: string, shopId: string, quantity: number, orderId?: string) {
    const product = await prisma.product.findFirst({
      where: { id: productId, shop_id: shopId }
    });
    
    if (!product) throw new Error("Product not found");
    if (product.stock < quantity) throw new Error("Insufficient stock");
    
    const previousStock = product.stock;
    const newStock = previousStock - quantity;
    
    const updatedProduct = await prisma.product.update({
      where: { id: productId, shop_id: shopId },
      data: { stock: newStock }
    });
    
    await prisma.stockHistory.create({
      data: {
        product_id: productId,
        shop_id: shopId,
        quantity: -quantity,
        previous_stock: previousStock,
        new_stock: newStock,
        reason: "ORDER",
        note: orderId ? `Order: ${orderId}` : undefined
      }
    });
    
    return updatedProduct;
  }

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
        stock: { lte: threshold, gt: 0 }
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
    const lowStockCount = products.filter(p => p.stock <= 5 && p.stock > 0).length;
    const outOfStockCount = products.filter(p => p.stock === 0).length;
    
    return {
      totalProducts,
      totalStockValue,
      lowStockCount,
      outOfStockCount,
      products
    };
  }
}