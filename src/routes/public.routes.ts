import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

const router = Router();

/**
 * @swagger
 * /api/public/shops/{slug}:
 *   get:
 *     summary: Récupère les infos publiques d'une boutique par son slug
 *     tags: [Public]
 */
router.get('/shops/:slug', async (req: Request, res: Response) => {
  try {
    const { slug } = req.params;
    const shop = await prisma.shop.findUnique({
      where: { slug },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        logoUrl: true,
        bannerUrl: true,
        whatsappBusiness: true,
        address: true,
        preferences: true,
        delivery_config_json: true,
        currency: true
      }
    });

    if (!shop) {
      res.status(404).json({ error: "Boutique non trouvée" });
      return;
    }

    res.json(shop);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/public/shops/{slug}/products:
 *   get:
 *     summary: Récupère le catalogue de produits d'une boutique
 *     tags: [Public]
 */
router.get('/shops/:slug/products', async (req: Request, res: Response) => {
  try {
    const { slug } = req.params;
    const { sort } = req.query;
    
    const shop = await prisma.shop.findUnique({
      where: { slug },
      select: { id: true }
    });

    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }

    const products = await prisma.product.findMany({
      where: { 
        shop_id: shop.id,
        isArchived: false,
        isAvailable: true,
        stock: { gt: 0 }
      },
      include: {
        globalCategory: true,
        merchantCategory: true
      },
      orderBy: sort === 'bestsellers' ? undefined : { createdAt: 'desc' }
    });

    // Calculate soldCount from orders (since items are stored as JSON)
    const orders = await prisma.order.findMany({
      where: {
        shop_id: shop.id,
        status: { in: ['COMPLETED', 'DELIVERED', 'PAID'] }
      },
      select: {
        items_json: true
      }
    });

    // Count sales per product
    const salesCount = new Map<string, number>();
    
    orders.forEach(order => {
      const items = order.items_json as any[];
      if (Array.isArray(items)) {
        items.forEach((item: any) => {
          const productId = item.product_id || item.id;
          const quantity = item.quantity || 1;
          if (productId) {
            const current = salesCount.get(productId) || 0;
            salesCount.set(productId, current + quantity);
          }
        });
      }
    });

    // Add soldCount to products
    let productsWithCount = products.map(product => ({
      ...product,
      soldCount: salesCount.get(product.id) || 0,
      order_count: salesCount.get(product.id) || 0
    }));

    // Sort by bestsellers if requested
    if (sort === 'bestsellers') {
      productsWithCount = productsWithCount.sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0));
    }

    res.json(productsWithCount);
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/public/shops/{slug}/best-sellers:
 *   get:
 *     summary: Get best selling products only
 *     tags: [Public]
 */
router.get('/shops/:slug/best-sellers', async (req: Request, res: Response) => {
  try {
    const { slug } = req.params;
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 8;
    
    const shop = await prisma.shop.findUnique({
      where: { slug },
      select: { id: true }
    });

    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }

    const products = await prisma.product.findMany({
      where: {
        shop_id: shop.id,
        isArchived: false,
        isAvailable: true,
        stock: { gt: 0 }
      },
      include: {
        globalCategory: true,
        merchantCategory: true
      }
    });

    // Calculate soldCount from orders
    const orders = await prisma.order.findMany({
      where: {
        shop_id: shop.id,
        status: { in: ['COMPLETED', 'DELIVERED', 'PAID'] }
      },
      select: {
        items_json: true
      }
    });

    const salesCount = new Map<string, number>();
    
    orders.forEach(order => {
      const items = order.items_json as any[];
      if (Array.isArray(items)) {
        items.forEach((item: any) => {
          const productId = item.product_id || item.id;
          const quantity = item.quantity || 1;
          if (productId) {
            const current = salesCount.get(productId) || 0;
            salesCount.set(productId, current + quantity);
          }
        });
      }
    });

    const productsWithCount = products
      .map(product => ({
        ...product,
        soldCount: salesCount.get(product.id) || 0,
        order_count: salesCount.get(product.id) || 0
      }))
      .sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0))
      .slice(0, limit);

    res.json(productsWithCount);
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/public/products/{id}:
 *   get:
 *     summary: Détails d'un produit spécifique
 *     tags: [Public]
 */
router.get('/products/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        shop: {
          select: {
            name: true,
            whatsappBusiness: true,
            logoUrl: true,
            slug: true
          }
        },
        globalCategory: true,
        merchantCategory: true
      }
    });

    if (!product) {
      res.status(404).json({ error: "Produit non trouvé" });
      return;
    }

    // Calculate soldCount for this specific product
    const orders = await prisma.order.findMany({
      where: {
        shop_id: product.shop_id,
        status: { in: ['COMPLETED', 'DELIVERED', 'PAID'] }
      },
      select: {
        items_json: true
      }
    });

    let soldCount = 0;
    orders.forEach(order => {
      const items = order.items_json as any[];
      if (Array.isArray(items)) {
        items.forEach((item: any) => {
          const productId = item.product_id || item.id;
          if (productId === id) {
            soldCount += item.quantity || 1;
          }
        });
      }
    });

    // Remove price_floor from public response
    const { price_floor, ...publicProduct } = product as any;
    res.json({
      ...publicProduct,
      soldCount,
      order_count: soldCount
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/public/shops/{slug}/categories:
 *   get:
 *     summary: Get GLOBAL categories (system-wide)
 *     tags: [Public]
 */
router.get('/shops/:slug/categories', async (req: Request, res: Response) => {
  try {
    const categories = await prisma.globalCategory.findMany({
      orderBy: { name: 'asc' }
    });
    res.json(categories);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/public/negotiate:
 *   post:
 *     summary: Vérifie si une offre de prix est acceptable
 *     tags: [Public]
 */
router.post('/negotiate', async (req: Request, res: Response) => {
  try {
    const { productId, offeredPrice } = req.body;
    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { price_floor: true, price_public: true, title: true }
    });

    if (!product) {
      res.status(404).json({ error: "Produit non trouvé" });
      return;
    }

    const isAccepted = offeredPrice >= product.price_floor;
    const saving = product.price_public - offeredPrice;

    res.json({ 
      accepted: isAccepted,
      message: isAccepted ? `✅ Offre acceptée ! Prix final: ${offeredPrice.toLocaleString()} FCFA` : "❌ Offre trop basse. Essayez un prix plus élevé.",
      saving: isAccepted ? saving : 0,
      counterPrice: !isAccepted ? product.price_floor : null
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/public/shops/{slug}/catalog:
 *   get:
 *     summary: Get shop, categories, AND products in ONE request
 *     tags: [Public]
 */
router.get('/shops/:slug/catalog', async (req: Request, res: Response) => {
  try {
    const { slug } = req.params;
    
    const shop = await prisma.shop.findUnique({
      where: { slug }
    });
    
    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }
    
    const [categories, products, orders] = await Promise.all([
      prisma.globalCategory.findMany({
        orderBy: { name: 'asc' }
      }),
      prisma.product.findMany({
        where: {
          shop_id: shop.id,
          isArchived: false,
          isAvailable: true,
          stock: { gt: 0 }
        },
        include: {
          globalCategory: true,
          merchantCategory: true
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.order.findMany({
        where: {
          shop_id: shop.id,
          status: { in: ['COMPLETED', 'DELIVERED', 'PAID'] }
        },
        select: {
          items_json: true
        }
      })
    ]);

    // Calculate soldCount for all products
    const salesCount = new Map<string, number>();
    orders.forEach(order => {
      const items = order.items_json as any[];
      if (Array.isArray(items)) {
        items.forEach((item: any) => {
          const productId = item.product_id || item.id;
          const quantity = item.quantity || 1;
          if (productId) {
            const current = salesCount.get(productId) || 0;
            salesCount.set(productId, current + quantity);
          }
        });
      }
    });

    const productsWithCount = products.map(product => ({
      ...product,
      soldCount: salesCount.get(product.id) || 0,
      order_count: salesCount.get(product.id) || 0
    }));
    
    res.json({
      shop,
      categories,
      products: productsWithCount
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;