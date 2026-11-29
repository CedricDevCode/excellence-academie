import { Request, Response, NextFunction } from 'express';
import { audit } from '../services/auditService';

type Permission = `${string}:${'read' | 'write' | 'delete'}`;

const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  ADMIN: [
    'students:read', 'students:write', 'students:delete',
    'payments:read', 'payments:write', 'payments:delete',
    'settings:read', 'settings:write',
    'reports:read', 'audit:read', 'users:read', 'users:write', 'users:delete',
    'attendance:read', 'attendance:write', 'grades:read', 'grades:write',
    'exams:read', 'exams:write', 'leads:read', 'leads:write',
  ],
  ACCOUNTANT: ['payments:read', 'payments:write', 'reports:read', 'students:read'],
  SECRETARY: ['students:read', 'students:write', 'attendance:read', 'attendance:write', 'leads:read', 'leads:write'],
  TEACHER: ['students:read', 'attendance:read', 'attendance:write', 'grades:read', 'grades:write', 'exams:read', 'exams:write'],
  PARENT: ['grades:read'],
  STUDENT: ['grades:read', 'exams:read'],
};

export function hasPermission(role: string, permission: Permission): boolean {
  return (ROLE_PERMISSIONS[role] || []).includes(permission);
}

export function requirePermission(permission: Permission) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: 'Non authentifié.' });
    if (!hasPermission(req.user.role, permission)) {
      await audit({
        req,
        action: 'access.denied',
        entity: permission.split(':')[0],
        details: { permission, role: req.user.role },
      });
      return res.status(403).json({ error: 'Permission insuffisante.' });
    }
    next();
  };
}

export function auditAction(action: string, entity: string, getEntityId?: (req: Request) => string | null) {
  return async (req: Request, res: Response, next: NextFunction) => {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        void audit({
          req,
          action,
          entity,
          entityId: getEntityId?.(req) ?? (req.params?.id ?? null),
          details: { method: req.method, path: req.originalUrl },
        });
      }
    });
    next();
  };
}
