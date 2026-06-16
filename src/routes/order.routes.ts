import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { authenticateToken, AuthRequest } from '../middlewares/auth.middleware';
import { ShopService } from '../services/shop.service';

const router = Router();

// Get all orders for the authenticated shop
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

// Get a single order by ID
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
    res.status(500).json({ error: error.message });
  }
});

// Update order status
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
      res.status(400).json({ error: "Invalid status" });
      return;
    }

    const order = await prisma.order.updateMany({
      where: { 
        id: req.params.id,
        shop_id: shop.id 
      },
      data: { status }
    });

    res.json({ success: true, message: "Status updated" });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Create a new order (from checkout)
router.post('/', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const { client_phone, client_name, delivery_address, items_json, total_price } = req.body;
    const shop = await ShopService.getShopByUser(userId);
    
    if (!shop) {
      res.status(404).json({ error: "Shop not found" });
      return;
    }

    // Generate a unique order reference
    const order_reference = 'ORD-' + Date.now() + '-' + Math.floor(Math.random() * 1000);

    const order = await prisma.order.create({
      data: {
        order_reference,
        client_phone,
        client_name,
        delivery_address,
        shop_id: shop.id,
        items_json,
        total_price,
        status: 'PENDING'
      }
    });

    res.status(201).json(order);
  } catch (error: any) {
    console.error('Error creating order:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;