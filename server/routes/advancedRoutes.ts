import { Router } from 'express';
import { authenticateToken, requireRole } from '../middleware/authMiddleware';
import { requirePermission, auditAction } from '../middleware/rbacMiddleware';
import * as c from '../controllers/advancedController';

const router = Router();
router.use(authenticateToken);

router.get('/options', c.options);
router.post('/leads/:id/convert', requirePermission('leads:write'), auditAction('convert', 'lead'), c.convertLead);
router.post('/exams/:id/attempt', requirePermission('exams:read'), c.submitExamAttempt);
router.get('/invoices/next-number', requirePermission('payments:read'), c.nextInvoiceNumber);

const routes: Array<{
  path: string;
  entity: string;
  read: Parameters<typeof requirePermission>[0];
  write: Parameters<typeof requirePermission>[0];
  del: Parameters<typeof requirePermission>[0];
}> = [
  { path: 'attendance', entity: 'attendance', read: 'attendance:read', write: 'attendance:write', del: 'students:delete' },
  { path: 'report-cards', entity: 'reportcard', read: 'grades:read', write: 'grades:write', del: 'grades:write' },
  { path: 'exams', entity: 'exam', read: 'exams:read', write: 'exams:write', del: 'exams:write' },
  { path: 'attempts', entity: 'attempt', read: 'exams:read', write: 'exams:write', del: 'exams:write' },
  { path: 'leads', entity: 'lead', read: 'leads:read', write: 'leads:write', del: 'leads:write' },
  { path: 'invoices', entity: 'invoice', read: 'payments:read', write: 'payments:write', del: 'payments:delete' },
];

for (const r of routes) {
  router.get(`/${r.path}`, requirePermission(r.read), c.list(r.entity));
  router.get(`/${r.path}/:id`, requirePermission(r.read), c.get(r.entity));
  router.post(
    `/${r.path}`,
    requirePermission(r.write),
    auditAction('create', r.entity),
    c.create(r.entity),
  );
  router.put(
    `/${r.path}/:id`,
    requirePermission(r.write),
    auditAction('update', r.entity),
    c.update(r.entity),
  );
  router.delete(
    `/${r.path}/:id`,
    requirePermission(r.del),
    auditAction('delete', r.entity),
    c.remove(r.entity),
  );
}

export default router;
