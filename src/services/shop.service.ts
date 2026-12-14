import { prisma } from '../lib/prisma';

export class ShopService {
  static async createShop(userId: string, name: string) {
  // Get the authenticated user's phone number
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      phone: true
    }
  });

  if (!user) {
    throw new Error("Utilisateur introuvable");
  }

  if (!user.phone) {
    throw new Error("Aucun numéro de téléphone associé à ce compte");
  }

  // Génération du slug
  const slug =
    name.toLowerCase().replace(/[^a-z0-9]+/g, '-') +
    '-' +
    Math.floor(Math.random() * 1000);

  return prisma.shop.create({
    data: {
      user_id: userId,
      name,
      slug,

      // Automatically use the phone entered during registration
      whatsappBusiness: user.phone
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
