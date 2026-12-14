import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { authenticateToken, AuthRequest } from '../middlewares/auth.middleware';
import { ShopService } from '../services/shop.service';

const router = Router();

// ============================================
// GET ALL ORDERS (Merchant dashboard)
// ============================================
router.get('/', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    
    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }

    const orders = await prisma.order.findMany({
      where: { shop_id: shop.id },
      orderBy: { createdAt: 'desc' }
    });

    res.json(orders);
  } catch (error: any) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// GET SINGLE ORDER
// ============================================
router.get('/:id', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const shop = await ShopService.getShopByUser(userId);
    
    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }

    const order = await prisma.order.findFirst({
      where: { 
        id: req.params.id,
        shop_id: shop.id 
      }
    });

    if (!order) {
      res.status(404).json({ error: "Order not found" });
      return;
    }

    res.json(order);
  } catch (error: any) {
    console.error('Error fetching order:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// UPDATE ORDER STATUS (With timestamps)
// ============================================
router.patch('/:id/status', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const { status } = req.body;
    const shop = await ShopService.getShopByUser(userId);
    
    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }

    const validStatuses = ['PENDING', 'CONFIRMED', 'SHIPPING', 'DELIVERED', 'CANCELLED'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: "Invalid status. Must be: PENDING, CONFIRMED, SHIPPING, DELIVERED, CANCELLED" });
      return;
    }

    // Check if order exists and belongs to shop
    const existingOrder = await prisma.order.findFirst({
      where: { 
        id: req.params.id,
        shop_id: shop.id 
      }
    });

    if (!existingOrder) {
      res.status(404).json({ error: "Order not found" });
      return;
    }

    // Build update data with timestamps
    const updateData: any = { status };

    // Set specific timestamps based on status
    switch (status) {
      case 'CONFIRMED':
        updateData.confirmedAt = new Date();
        break;
      case 'SHIPPING':
        updateData.shippedAt = new Date();
        break;
      case 'DELIVERED':
        updateData.deliveredAt = new Date();
        break;
      case 'CANCELLED':
        updateData.cancelledAt = new Date();
        break;
    }

    const order = await prisma.order.update({
      where: { id: req.params.id },
      data: updateData
    });

    res.json({ 
      success: true, 
      message: `Status updated to ${status}`,
      order: {
        id: order.id,
        reference: order.order_reference,
        status: order.status,
        confirmedAt: order.confirmedAt,
        shippedAt: order.shippedAt,
        deliveredAt: order.deliveredAt,
        cancelledAt: order.cancelledAt
      }
    });
  } catch (error: any) {
    console.error('Error updating order status:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// ❌ REMOVED: POST / (Create order)
// Customers now use POST /api/public/checkout
// ============================================

export default router;