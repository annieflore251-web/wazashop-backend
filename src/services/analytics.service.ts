import { prisma } from '../lib/prisma';

export class AnalyticsService {
  static async getFlashSaleStats(shopId: string) {
    // Get ALL sales for active count and clicks
    const allSales = await prisma.flashSale.findMany({
      where: { shop_id: shopId }
    });

    // Get ONLY ACTIVE sales for average calculations
    const activeSales = await prisma.flashSale.findMany({
      where: {
        shop_id: shopId,
        isActive: true,
        expiresAt: { gt: new Date() }
      }
    });

    const totalClicks = allSales.reduce((sum, sale) => sum + (sale.clicks || 0), 0);
    const activeCount = activeSales.length;

    let avgDiscount = 0;
    let avgDuration = 0;

    if (activeSales.length > 0) {
      avgDiscount = Math.round(activeSales.reduce((sum, sale) => sum + sale.discount_pct, 0) / activeSales.length);
      avgDuration = Math.round(activeSales.reduce((sum, sale) => sum + (sale.duration || 24), 0) / activeSales.length);
    }

    return {
      totalClicks,
      avgDiscount,
      avgDuration,
      activeCount
    };
  }

  static async trackPromoClick(code: string) {
    return prisma.flashSale.update({
      where: { code },
      data: { clicks: { increment: 1 } }
    });
  }
}