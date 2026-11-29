import { Request } from 'express';
import prisma from '../utils/prisma';

type AuditInput = {
  req: Request;
  action: string;
  entity: string;
  entityId?: string | null;
  details?: unknown;
};

function clientIp(req: Request): string | null {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') return forwarded.split(',')[0]?.trim() || null;
  return req.ip || req.socket?.remoteAddress || null;
}

export async function audit({ req, action, entity, entityId, details }: AuditInput) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: req.user?.id ?? null,
        actorName: req.user?.name ?? req.user?.email ?? null,
        action,
        entity,
        entityId: entityId ?? null,
        details: details === undefined ? null : JSON.stringify(details).slice(0, 4000),
        ip: clientIp(req),
      },
    });
  } catch (error) {
    console.error('Audit log error:', error);
  }
}
