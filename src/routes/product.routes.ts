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
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               price_public:
 *                 type: integer
 *               price_floor:
 *                 type: integer
 *               stock:
 *                 type: integer
 *               media:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: binary
 *     responses:
 *       201:
 *         description: Produit ajouté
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

    // Parse attributes if they come as string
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
 *     responses:
 *       200:
 *         description: Succès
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
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Détails du produit
 */
router.get('/:id', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const product = await ProductService.getProductById(req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found" });
    res.json(product);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/products/{id}:
 *   put:
 *     summary: Met à jour un produit
 *     tags: [Produit]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Produit mis à jour
 */
router.put('/:id', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) return res.status(403).json({ error: "Shop not found" });

    const updatedProduct = await ProductService.updateProduct(req.params.id, shop.id, req.body);
    res.json(updatedProduct);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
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
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Produit supprimé
 */
router.delete('/:id', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) return res.status(403).json({ error: "Shop not found" });

    await ProductService.deleteProduct(req.params.id, shop.id);
    res.status(204).send();
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});
// Archive product
router.patch('/:id/archive', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }
    
    const product = await ProductService.archiveProduct(req.params.id, shop.id);
    res.json(product);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Unarchive product
router.patch('/:id/unarchive', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }
    
    const product = await ProductService.unarchiveProduct(req.params.id, shop.id);
    res.json(product);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Mark as unavailable
router.patch('/:id/unavailable', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }
    
    const product = await ProductService.markAsUnavailable(req.params.id, shop.id);
    res.json(product);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Restock product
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
      res.status(404).json({ error: "Shop not found" });
      return;
    }
    
    const product = await ProductService.restockProduct(req.params.id, shop.id, quantity);
    res.json(product);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
