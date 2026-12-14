// src/routes/product.routes.ts

import { Router, Response } from 'express';
import { ProductService } from '../services/product.service';
import { ShopService } from '../services/shop.service';
import { authenticateToken, AuthRequest } from '../middlewares/auth.middleware';
import { upload } from '../utils/multer.config';

const router = Router();

/**
 * @swagger
 * /api/products:
 *   post:
 *     summary: Ajoute un nouveau produit à la boutique de l'utilisateur
 *     tags: [Produit]
 *     security:
 *       - bearerAuth: []
 */
router.post('/', authenticateToken, upload.array('media', 5), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const { title, description, price_public, price_floor, stock, global_category_id, merchant_category_id, attributes } = req.body;
    
    if (!title || !price_public || !price_floor) {
      res.status(400).json({ error: "Champs obligatoires manquants" });
      return;
    }

    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      res.status(403).json({ error: "Vous devez créer une boutique d'abord" });
      return;
    }

    const files = req.files as Express.Multer.File[];
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const mediaUrls = files ? files.map(file => `${baseUrl}/uploads/${file.filename}`) : [];

    let parsedAttributes = attributes;
    if (typeof attributes === 'string') {
      try {
        parsedAttributes = JSON.parse(attributes);
      } catch (e) {
        parsedAttributes = {};
      }
    }

    const product = await ProductService.createProduct(
      shop.id,
      title,
      parseInt(price_public, 10),
      parseInt(price_floor, 10),
      parseInt(stock || "0", 10),
      mediaUrls,
      global_category_id,
      merchant_category_id,
      parsedAttributes,
      description
    );

    res.status(201).json(product);
  } catch (error: any) {
    console.error('❌ Create product error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/products:
 *   get:
 *     summary: Liste les produits de la boutique de l'utilisateur
 *     tags: [Produit]
 *     security:
 *       - bearerAuth: []
 */
router.get('/', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    
    if (!shop) {
      res.status(403).json({ error: "Vous n'avez pas de boutique" });
      return;
    }

    const products = await ProductService.getProductsByShop(shop.id);
    res.json(products);
  } catch (error: any) {
    console.error('❌ Get products error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/products/{id}:
 *   get:
 *     summary: Récupère les détails d'un produit
 *     tags: [Produit]
 *     security:
 *       - bearerAuth: []
 */
router.get('/:id', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const product = await ProductService.getProductById(req.params.id);
    if (!product) {
      return res.status(404).json({ error: "Product not found" });
    }
    res.json(product);
  } catch (error: any) {
    console.error('❌ Get product error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================================
// ✅ UPDATE PRODUCT - FIXED
// ==========================================================

/**
 * @swagger
 * /api/products/{id}:
 *   put:
 *     summary: Met à jour un produit
 *     tags: [Produit]
 *     security:
 *       - bearerAuth: []
 */
router.put('/:id', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);

    if (!shop) {
      return res.status(403).json({
        error: "Shop not found"
      });
    }

    console.log("📝 UPDATE PRODUCT REQUEST");
    console.log("Product ID:", req.params.id);
    console.log("Shop ID:", shop.id);
    console.log("Body:", JSON.stringify(req.body, null, 2));

    const updatedProduct = await ProductService.updateProduct(
      req.params.id,
      shop.id,
      req.body
    );

    res.json(updatedProduct);

  } catch (error: any) {
    console.error("❌ UPDATE PRODUCT ERROR:", error);

    const message = error.message || "Erreur lors de la mise à jour";

    // Return 400 for validation errors, 500 for server errors
    if (
      message.includes("catégorie") ||
      message.includes("category") ||
      message.includes("Produit non trouvé") ||
      message.includes("Stock") ||
      message.includes("existe pas")
    ) {
      return res.status(400).json({
        error: message
      });
    }

    return res.status(500).json({
      error: message
    });
  }
});

/**
 * @swagger
 * /api/products/{id}:
 *   delete:
 *     summary: Supprime un produit
 *     tags: [Produit]
 *     security:
 *       - bearerAuth: []
 */
router.delete('/:id', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      return res.status(403).json({ error: "Shop not found" });
    }

    await ProductService.deleteProduct(req.params.id, shop.id);
    res.status(204).send();
  } catch (error: any) {
    console.error('❌ Delete product error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================================
// ARCHIVE / UNARCHIVE
// ==========================================================

router.patch('/:id/archive', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      return res.status(404).json({ error: "Shop not found" });
    }
    
    const product = await ProductService.archiveProduct(req.params.id, shop.id);
    res.json(product);
  } catch (error: any) {
    console.error('❌ Archive product error:', error);
    res.status(500).json({ error: error.message });
  }
});

router.patch('/:id/unarchive', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      return res.status(404).json({ error: "Shop not found" });
    }
    
    const product = await ProductService.unarchiveProduct(req.params.id, shop.id);
    res.json(product);
  } catch (error: any) {
    console.error('❌ Unarchive product error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================================
// MARK AS UNAVAILABLE
// ==========================================================

router.patch('/:id/unavailable', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      return res.status(404).json({ error: "Shop not found" });
    }
    
    const product = await ProductService.markAsUnavailable(req.params.id, shop.id);
    res.json(product);
  } catch (error: any) {
    console.error('❌ Mark unavailable error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================================
// RESTOCK
// ==========================================================

router.post('/:id/restock', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const { quantity } = req.body;
    
    if (!quantity || quantity <= 0) {
      res.status(400).json({ error: "Valid quantity required" });
      return;
    }
    
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      return res.status(404).json({ error: "Shop not found" });
    }
    
    const product = await ProductService.restockProduct(req.params.id, shop.id, quantity);
    res.json(product);
  } catch (error: any) {
    console.error('❌ Restock error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;