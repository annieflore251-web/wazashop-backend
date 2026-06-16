import { prisma } from '../lib/prisma';

export class FlashSaleService {
  static async createFlashSale(
    shopId: string, 
    name: string, 
    discountPct: number, 
    durationHours: number,
    applyTo: string = "all",
    productIds: string[] = []
  ) {
    const code = name.toUpperCase().replace(/[^A-Z0-9]/g, '_') + '_' + Math.floor(Math.random() * 10000);
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + durationHours);

    console.log("Creating flash sale with:", {
      shop_id: shopId,
      name,
      discount_pct: discountPct,
      code,
      duration: durationHours,
      expiresAt,
      applyTo,
      productIds
    });

    return prisma.flashSale.create({
      data: {
        shop_id: shopId,
        name,
        discount_pct: discountPct,
        code,
        duration: durationHours,
        expiresAt,
        applyTo: applyTo || "all",
        productIds: applyTo === "selected" ? productIds : []
      }
    });
  }

  static async getFlashSalesByShop(shopId: string) {
    return prisma.flashSale.findMany({
      where: { shop_id: shopId },
      orderBy: { createdAt: 'desc' }
    });
  }

  static async getFlashSaleByCode(code: string) {
    const sale = await prisma.flashSale.findUnique({
      where: { code },
      include: { shop: true }
    });

    if (!sale) return null;
    
    if (!sale.isActive || sale.expiresAt < new Date()) {
      return { ...sale, isExpired: true };
    }

    return { ...sale, isExpired: false };
  }

  static async toggleActive(id: string, shopId: string, isActive: boolean) {
    return prisma.flashSale.updateMany({
      where: { id, shop_id: shopId },
      data: { isActive }
    });
  }

  static async getDiscountedPrice(productId: string, shopId: string) {
    const activeSale = await prisma.flashSale.findFirst({
      where: {
        shop_id: shopId,
        isActive: true,
        expiresAt: { gt: new Date() }
      }
    });
    
    if (!activeSale) return null;
    
    const product = await prisma.product.findFirst({
      where: { id: productId, shop_id: shopId }
    });
    
    if (!product) return null;
    
    if (activeSale.applyTo === "all") {
      return {
        discount: activeSale.discount_pct,
        originalPrice: product.price_public,
        discountedPrice: Math.round(product.price_public * (1 - activeSale.discount_pct / 100)),
        saleId: activeSale.id,
        saleName: activeSale.name,
        code: activeSale.code,
        expiresAt: activeSale.expiresAt
      };
    }
    
    const selectedProductIds = activeSale.productIds as string[];
    if (selectedProductIds && selectedProductIds.includes(productId)) {
      return {
        discount: activeSale.discount_pct,
        originalPrice: product.price_public,
        discountedPrice: Math.round(product.price_public * (1 - activeSale.discount_pct / 100)),
        saleId: activeSale.id,
        saleName: activeSale.name,
        code: activeSale.code,
        expiresAt: activeSale.expiresAt
      };
    }
    
    return null;
  }

  static async getProductsWithDiscount(shopId: string, products: any[]) {
    const activeSale = await prisma.flashSale.findFirst({
      where: {
        shop_id: shopId,
        isActive: true,
        expiresAt: { gt: new Date() }
      }
    });
    
    if (!activeSale) {
      return products.map(p => ({
        ...p,
        hasDiscount: false,
        discountedPrice: null
      }));
    }
    
    const selectedProductIds = activeSale.applyTo === "selected" 
      ? (activeSale.productIds as string[]) 
      : null;
    
    return products.map(product => {
      let hasDiscount = false;
      
      if (activeSale.applyTo === "all") {
        hasDiscount = true;
      } else if (selectedProductIds && selectedProductIds.includes(product.id)) {
        hasDiscount = true;
      }
      
      if (hasDiscount) {
        return {
          ...product,
          hasDiscount: true,
          discount: activeSale.discount_pct,
          originalPrice: product.price_public,
          discountedPrice: Math.round(product.price_public * (1 - activeSale.discount_pct / 100)),
          saleName: activeSale.name,
          saleCode: activeSale.code,
          expiresAt: activeSale.expiresAt
        };
      }
      
      return {
        ...product,
        hasDiscount: false,
        discountedPrice: null
      };
    });
  }
}