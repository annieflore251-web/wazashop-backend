import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { AiService } from '../services/ai.service';
import { generateWhatsAppMessage, createWhatsAppLink } from '../utils/whatsapp';

const router = Router();

const toPublicProduct = (product: any) => {
  const { price_floor, ...publicProduct } = product;
  return publicProduct;
};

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
      ...toPublicProduct(product),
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
        ...toPublicProduct(product),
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
    const publicProduct = toPublicProduct(product as any);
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

// src/routes/public.routes.ts

// src/routes/public.routes.ts

/**
 * @swagger
 * /api/public/negotiate:
 *   post:
 *     summary: Free-text negotiation (customer can type anything)
 *     tags: [Public]
 */
router.post('/negotiate', async (req: Request, res: Response) => {
  try {
    const { 
      productId, 
      message,      // ✅ Now accepts free text, not just a number
      history,
      round: clientRound
    } = req.body;

    console.log('📥 Negotiation request:', { 
      productId, 
      message: message?.slice(0, 100), 
      historyLength: history?.length || 0,
      clientRound
    });

    if (!productId || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: "Produit et message requis" });
      return;
    }

    // ✅ Always fetch from database - NEVER trust client
    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        isArchived: false,
        isAvailable: true,
        stock: { gt: 0 }
      },
      select: { 
        price_floor: true, 
        price_public: true, 
        title: true,
        description: true,
        shop_id: true,
        shop: {
          select: {
            preferences: true
          }
        },
        globalCategory: {
          select: { name: true }
        },
        merchantCategory: {
          select: { name: true }
        }
      }
    });
    
    if (!product) {
      res.status(404).json({ error: "Produit non trouve ou indisponible" });
      return;
    }

    console.log('✅ Product data from DB:', {
      title: product.title,
      price_public: product.price_public,
      price_floor: product.price_floor
    });

    // ✅ Use client's round if provided
    const trimmedHistory = Array.isArray(history) ? history.slice(-20) : [];
    const round = Number.isFinite(clientRound) && clientRound > 0 
      ? clientRound 
      : undefined;

    // Extract previous counter price from history
    let previousCounterPrice: number | null = null;
    const assistantMessages = [...trimmedHistory].filter((h: any) => h.role !== "user").reverse();
    for (const msg of assistantMessages) {
      const match = msg.content.match(/([\d][\d\s.,]{1,})\s*FCFA/i);
      if (match) {
        const numeric = Number(match[1].replace(/[^\d]/g, ""));
        if (Number.isFinite(numeric) && numeric > 0) {
          previousCounterPrice = numeric;
          break;
        }
      }
    }

    // ✅ Get seller style from shop preferences
    const sellerStyle = (product.shop?.preferences as any)?.negotiationStyle || 'friendly';
    const productCategory = product.merchantCategory?.name || product.globalCategory?.name;

    // ✅ Call AI service with free text
    const result = await AiService.respondToMessage({
      title: product.title,
      pricePublic: product.price_public,
      priceFloor: product.price_floor,
      message: message.trim().slice(0, 500), // ✅ Free text!
      history: trimmedHistory,
      round,
      previousCounterPrice,
      sellerStyle,
      productDescription: product.description || undefined,
      productCategory,
    });

    console.log('📤 AI Result:', {
      decision: result.decision,
      message: result.message?.slice(0, 100),
      price: result.counterPrice || result.finalPrice,
      round: result.round,
      isFinalOffer: result.isFinalOffer
    });

    res.json({
      accepted: result.accepted,
      decision: result.decision, // ✅ 'accept' | 'counter' | 'chat'
      message: result.message,
      saving: result.accepted && result.finalPrice !== null
        ? Math.max(product.price_public - result.finalPrice, 0)
        : 0,
      finalPrice: result.finalPrice,
      counterPrice: result.counterPrice,
      aiPowered: result.aiPowered,
      round: result.round,
      isFinalOffer: result.isFinalOffer
    });

  } catch (error: any) {
    console.error('❌ Negotiation error:', error);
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
        ...toPublicProduct(product),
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
// src/routes/public.routes.ts - Complete Checkout Route (CLEANED)

/**
 * @swagger
 * /api/public/checkout:
 *   post:
 *     summary: Customer places an order (public, no auth required)
 *     tags: [Public]
 */
// src/routes/public.routes.ts - FIXED Checkout Route

router.post('/checkout', async (req: Request, res: Response) => {
  try {
    const {
      shopSlug,
      client_name,
      client_phone,
      delivery_address,
      delivery_zone,
      items,
      delivery_method,
      note
    } = req.body;

    // 1. VALIDATE REQUIRED FIELDS
    if (!shopSlug) {
      res.status(400).json({ error: "Shop slug is required" });
      return;
    }

    if (!client_phone) {
      res.status(400).json({ error: "Client phone number is required" });
      return;
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: "At least one item is required" });
      return;
    }

    if (!delivery_zone) {
      res.status(400).json({ error: "Delivery zone is required" });
      return;
    }

    // ✅ 2. FIND SHOP - INCLUDING USER PHONE
    const shop = await prisma.shop.findUnique({
      where: { slug: shopSlug },
      select: {
        id: true,
        name: true,
        whatsappBusiness: true,
        delivery_fee: true,
        free_delivery_threshold: true,
        user: {
          select: {
            phone: true
          }
        }
      }
    });

    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }

    // ✅ Get merchant phone from user (fallback to whatsappBusiness)
    const merchantPhone = shop.user?.phone || shop.whatsappBusiness;

    // 3. VALIDATE EACH ITEM
    let subtotal = 0;
    const validatedItems = [];

    for (const item of items) {
      if (!item.productId) {
        res.status(400).json({ error: "productId requis pour chaque article" });
        return;
      }

      const product = await prisma.product.findFirst({
        where: {
          id: item.productId,
          shop_id: shop.id,
          isArchived: false,
          isAvailable: true,
          stock: { gt: 0 }
        },
        select: { 
          title: true, 
          price_public: true, 
          price_floor: true, 
          stock: true 
        }
      });

      if (!product) {
        res.status(404).json({ 
          error: `Produit introuvable ou indisponible: ${item.productId}` 
        });
        return;
      }

      const quantity = Number(item.quantity);
      
      if (!Number.isInteger(quantity) || quantity <= 0) {
        res.status(400).json({
          error: `Quantité invalide pour ${product.title}`
        });
        return;
      }

      if (product.stock < quantity) {
        res.status(400).json({
          error: `Stock insuffisant pour "${product.title}"`,
          availableStock: product.stock,
          requestedQuantity: quantity
        });
        return;
      }

      const requestedPrice = Number(item.price);
      let price = product.price_public;
      
      if (Number.isFinite(requestedPrice) && requestedPrice > 0) {
        price = Math.min(Math.max(requestedPrice, product.price_floor), product.price_public);
      }

      const itemSubtotal = price * quantity;
      subtotal += itemSubtotal;

      validatedItems.push({
        productId: item.productId,
        title: product.title,
        quantity: quantity,
        price: price,
        original_price: product.price_public,
        subtotal: itemSubtotal
      });
    }

    // 4. CALCULATE DELIVERY
    const deliveryFee = shop.delivery_fee || 1500;
    const freeThreshold = shop.free_delivery_threshold || 50000;
    const deliveryCost = subtotal >= freeThreshold ? 0 : deliveryFee;
    const totalPrice = subtotal + deliveryCost;

    // 5. GENERATE ORDER REFERENCE
    const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    const order_reference = `ORD-${dateStr}-${random}`;

    // 6. CREATE ORDER + REDUCE STOCK
    const order = await prisma.$transaction(async (tx) => {
      
      for (const item of validatedItems) {
        const product = await tx.product.findFirst({
          where: {
            id: item.productId,
            shop_id: shop.id
          },
          select: { stock: true, title: true }
        });

        if (!product) {
          throw new Error(`Produit non trouvé: ${item.productId}`);
        }

        if (product.stock < item.quantity) {
          throw new Error(
            `Stock insuffisant pour "${product.title}". Disponible: ${product.stock}, demandé: ${item.quantity}`
          );
        }

        const previousStock = product.stock;
        const newStock = previousStock - item.quantity;

        await tx.product.update({
          where: { id: item.productId },
          data: {
            stock: newStock,
            isAvailable: newStock > 0
          }
        });

        await tx.stockHistory.create({
          data: {
            product_id: item.productId,
            shop_id: shop.id,
            quantity: -item.quantity,
            previous_stock: previousStock,
            new_stock: newStock,
            reason: "ORDER",
            note: note || `Commande: ${order_reference}`
          }
        });
      }

      const newOrder = await tx.order.create({
        data: {
          order_reference,
          client_name: client_name || null,
          client_phone: client_phone,
          delivery_address: delivery_address || null,
          delivery_zone: delivery_zone,
          delivery_fee_applied: deliveryCost,
          shop_id: shop.id,
          items_json: validatedItems,
          subtotal: subtotal,
          delivery_cost: deliveryCost,
          total_price: totalPrice,
          delivery_method: delivery_method || 'HOME_DELIVERY',
          status: 'PENDING'
        }
      });

      return newOrder;
    });

    // 7. GENERATE WHATSAPP MESSAGE - ✅ USE merchantPhone
    const message = generateWhatsAppMessage(order, shop);
    const whatsappLink = createWhatsAppLink(merchantPhone, message);

    // 8. RETURN RESPONSE - ✅ USE merchantPhone
    res.status(201).json({
      success: true,
      message: "Commande créée avec succès",
      order: {
        id: order.id,
        reference: order.order_reference,
        status: order.status,
        subtotal: order.subtotal,
        delivery_cost: order.delivery_cost,
        delivery_zone: order.delivery_zone,
        total: order.total_price,
        createdAt: order.createdAt
      },
      shop: {
        name: shop.name,
        whatsapp: merchantPhone
      },
      whatsappLink: whatsappLink
    });

  } catch (error: any) {
    console.error('❌ Checkout error:', error);

    if (error.message?.includes('Stock insuffisant')) {
      res.status(400).json({
        error: error.message
      });
      return;
    }

    res.status(500).json({
      error: "Erreur lors de la création de la commande",
      details: error.message
    });
  }
});

export default router;