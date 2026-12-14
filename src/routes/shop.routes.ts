import { Router, Response } from 'express';
import { ShopService } from '../services/shop.service';
import { authenticateToken, AuthRequest } from '../middlewares/auth.middleware';

import { upload } from '../utils/multer.config';

const router = Router();

/**
 * @swagger
 * components:
 *   securitySchemes:
 *     bearerAuth:
 *       type: http
 *       scheme: bearer
 *       bearerFormat: JWT
 */

/**
 * @swagger
 * /api/shops/mine:
 *   get:
 *     summary: Récupère la boutique de l'utilisateur connecté
 *     tags: [Boutique]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Succès
 *       404:
 *         description: Boutique non trouvée
 */
router.get('/mine', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    
    if (!shop) {
      res.status(404).json({ error: "Aucune boutique trouvée" });
      return;
    }
    
    res.json(shop);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/shops:
 *   post:
 *     summary: Crée une nouvelle boutique
 *     tags: [Boutique]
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
 *                 example: "Waza Test"
 *     responses:
 *       201:
 *         description: Boutique créée
 */
router.post('/', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const { name } = req.body;
    
    if (!name) {
      res.status(400).json({ error: "Le nom de la boutique est requis" });
      return;
    }
    
    const existingShop = await ShopService.getShopByUser(userId);
    if (existingShop) {
      res.status(400).json({ error: "Vous avez déjà une boutique" });
      return;
    }

    const shop = await ShopService.createShop(userId, name);
    res.status(201).json(shop);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/shops/mine:
 *   put:
 *     summary: Met à jour la configuration de la boutique
 *     tags: [Boutique]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Boutique mise à jour
 */
router.put('/mine', authenticateToken, upload.fields([{ name: 'logo', maxCount: 1 }, { name: 'banner', maxCount: 1 }]), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    
    if (!shop) {
      res.status(404).json({ error: "Aucune boutique trouvée" });
      return;
    }

    const { name, description, whatsappBusiness, address, preferences } = req.body;
    const files = req.files as { [fieldname: string]: Express.Multer.File[] };
    
    const updateData: any = {};
    if (name !== undefined && name.trim() !== '') updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (whatsappBusiness !== undefined) updateData.whatsappBusiness = whatsappBusiness;
    if (address !== undefined) updateData.address = address;
    
    if (preferences) {
      try {
        updateData.preferences = JSON.parse(preferences);
      } catch (e) {
        // Fallback or leave as is if it's already an object
        updateData.preferences = typeof preferences === 'object' ? preferences : {};
      }
    }
    
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    
    if (files && files.logo && files.logo.length > 0) {
      updateData.logoUrl = `${baseUrl}/uploads/${files.logo[0].filename}`;
    }
    
    if (files && files.banner && files.banner.length > 0) {
      updateData.bannerUrl = `${baseUrl}/uploads/${files.banner[0].filename}`;
    }

    const updatedShop = await ShopService.updateShop(shop.id, updateData);
    res.json(updatedShop);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;