import { Router, Response } from 'express';
import { FlashSaleService } from '../services/flashsale.service';
import { ShopService } from '../services/shop.service';
import { authenticateToken, AuthRequest } from '../middlewares/auth.middleware';

const router = Router();

/**
 * @swagger
 * /api/flash-sales:
 *   get:
 *     summary: Liste les ventes flash de la boutique
 *     tags: [Vente Flash]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste des ventes flash
 */
router.get('/', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) return res.status(404).json({ error: "Shop not found" });

    const sales = await FlashSaleService.getFlashSalesByShop(shop.id);
    res.json(sales);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/flash-sales:
 *   post:
 *     summary: Crée une nouvelle vente flash
 *     tags: [Vente Flash]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               discountPct:
 *                 type: integer
 *               durationHours:
 *                 type: integer
 *               applyTo:
 *                 type: string
 *                 enum: [all, selected]
 *               productIds:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       201:
 *         description: Vente flash créée
 */
router.post('/', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const { name, discountPct, durationHours, applyTo, productIds } = req.body;
    
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) return res.status(404).json({ error: "Shop not found" });

    const sale = await FlashSaleService.createFlashSale(
      shop.id, 
      name, 
      discountPct, 
      durationHours || 24,
      applyTo || "all",
      productIds || []
    );
    res.status(201).json(sale);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/flash-sales/{code}/verify:
 *   get:
 *     summary: Vérifie un lien de vente flash (Public)
 *     tags: [Vente Flash]
 *     responses:
 *       200:
 *         description: Infos sur la promo
 */
router.get('/:code/verify', async (req, res) => {
  try {
    const sale = await FlashSaleService.getFlashSaleByCode(req.params.code);
    if (!sale) return res.status(404).json({ error: "Lien invalide" });
    res.json(sale);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;