import prisma from './prisma';

export async function withPaymentLock<T>(reference: string, work: (tx: any) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${reference}))`;
    return work(tx);
  });
}
