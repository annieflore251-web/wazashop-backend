import { Router, Response } from 'express';
import { AnalyticsService } from '../services/analytics.service';
import { ShopService } from '../services/shop.service';
import { authenticateToken, AuthRequest } from '../middlewares/auth.middleware';

const router = Router();

router.get('/flash-sales-stats', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      return res.status(404).json({ error: "Shop not found" });
    }

    const stats = await AnalyticsService.getFlashSaleStats(shop.id);
    res.json(stats);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;