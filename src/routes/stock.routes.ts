import { Router, Response } from 'express';
import { ProductService } from '../services/product.service';
import { ShopService } from '../services/shop.service';
import { authenticateToken, AuthRequest } from '../middlewares/auth.middleware';

const router = Router();

// Get stock summary
router.get('/summary', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }
    
    const summary = await ProductService.getStockSummary(shop.id);
    res.json(summary);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Get low stock products
router.get('/low-stock', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }
    
    const threshold = req.query.threshold ? parseInt(req.query.threshold as string) : 5;
    const products = await ProductService.getLowStockProducts(shop.id, threshold);
    res.json(products);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Get out of stock products
router.get('/out-of-stock', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }
    
    const products = await ProductService.getOutOfStockProducts(shop.id);
    res.json(products);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Get stock history for a product
router.get('/history/:productId', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }
    
    const history = await ProductService.getStockHistory(req.params.productId, shop.id);
    res.json(history);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Bulk restock
router.post('/bulk-restock', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }
    
    const { updates } = req.body; // Array of { productId, quantity }
    
    const results = [];
    for (const update of updates) {
      const product = await ProductService.addStock(
        update.productId, 
        shop.id, 
        update.quantity, 
        "BULK_RESTOCK",
        update.note || "Bulk restock"
      );
      results.push(product);
    }
    
    res.json({ success: true, updated: results.length, results });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;