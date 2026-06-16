import { prisma } from '../lib/prisma';

export class ShopService {
  static async createShop(userId: string, name: string) {
    // Génération d'un slug basique (ex: "ma-boutique-123")
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Math.floor(Math.random() * 1000);
    
    return prisma.shop.create({
      data: {
        user_id: userId,
        name,
        slug
      }
    });
  }
  // In shop.service.ts

static async getShopBySlug(slug: string) {
  return prisma.shop.findUnique({
    where: { slug }
  });
}

  static async getShopByUser(userId: string) {
    return prisma.shop.findFirst({
      where: { user_id: userId }
    });
  }

  static async updateShop(id: string, data: any) {
    return prisma.shop.update({
      where: { id },
      data
    });
    
  }
}
