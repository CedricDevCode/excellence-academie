import { Router } from 'express';
import prisma from '../utils/prisma';
import { authenticateToken, requireRole } from '../middleware/authMiddleware';

const router = Router();
router.use(authenticateToken);
router.use(requireRole(['ADMIN']));

router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt((req.query.page as string) || '1'));
    const limit = Math.min(200, Math.max(1, parseInt((req.query.limit as string) || '50')));
    const entity = (req.query.entity as string) || undefined;
    const where = entity ? { entity } : {};
    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      prisma.auditLog.count({ where }),
    ]);
    res.json({ logs, total, page, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ error: 'Erreur lors de la lecture du journal' });
  }
});

export default router;
