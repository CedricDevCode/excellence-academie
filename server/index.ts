import './env';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcrypt';
import { prisma } from './utils/prisma';
import { authenticateToken } from './middleware/authMiddleware';

import userRoutes from './routes/userRoutes';
import paymentRoutes from './routes/paymentRoutes';
import authRoutes from './routes/authRoutes';
import notificationRoutes from './routes/notificationRoutes';
import expenseRoutes from './routes/expenseRoutes';
import statsRoutes from './routes/statsRoutes';
import receiptRoutes from './routes/receiptRoutes';
import testimonialRoutes from './routes/testimonialRoutes';
import courseRoutes from './routes/courseRoutes';
import calendarRoutes from './routes/calendarRoutes';
import evaluationRoutes from './routes/evaluationRoutes';
import cityRoutes from './routes/cityRoutes';
import sessionRoutes from './routes/sessionRoutes';
import subscriptionRoutes from './routes/subscriptionRoutes';
import contractRoutes from './routes/contractRoutes';
import shopRoutes from './routes/shopRoutes';
import bannerRoutes from './routes/bannerRoutes';
import blogRoutes from './routes/blogRoutes';
import siteConfigRoutes from './routes/siteConfigRoutes';
import categoryRoutes from './routes/categoryRoutes';
import pushRoutes from './routes/pushRoutes';
import appSettingsRoutes from './routes/appSettingsRoutes';
import mediaRoutes from './routes/mediaRoutes';
import auditRoutes from './routes/auditRoutes';
import advancedRoutes from './routes/advancedRoutes';
import quizRoutes from './routes/quizRoutes';
import { startQuizExpiryWorker } from './services/quizTimeService';
import chatRoutes from './routes/chatRoutes';
import { seedFormations } from './seed-courses';
import { ensureSessionTables } from './controllers/sessionController';
import { normalizeSubscriptionDueDates } from './controllers/subscriptionController';
import { ensureCategoryTable } from './controllers/categoryController';
import { backfillProductImages } from './backfillProductImages';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Ajoute les colonnes pricing manquantes à la table Course si elles n'existent pas (migration manquante) */
/** Rend les champs de signature du contrat nullables (contrat en attente de signature) */
async function ensureContractNullableColumns() {
  try {
    const cols: any[] = await prisma.$queryRaw`
      SELECT column_name::text AS column_name, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'Contract' AND table_schema = current_schema()
        AND column_name IN ('signatureData', 'signedAt')
    `;
    if (!cols.length) return;

    const notNullable = cols.filter((c: any) => c.is_nullable === 'NO').map((c: any) => c.column_name);
    for (const name of notNullable) {
      await prisma.$executeRawUnsafe(`ALTER TABLE "Contract" ALTER COLUMN "${name}" DROP NOT NULL`);
      console.log(`  Colonne Contract."${name}" rendue nullable`);
    }
    if (notNullable.includes('signedAt')) {
      await prisma.$executeRawUnsafe(`ALTER TABLE "Contract" ALTER COLUMN "signedAt" DROP DEFAULT`).catch(() => {});
    }
  } catch (err: any) {
    console.error('ContractColumns migration error:', err?.message || err);
  }
}

async function ensureCurrentSchemaEnums() {
  const [session]: any[] = await prisma.$queryRaw`SELECT current_schema()::text AS schema`;
  const currentSchema = session?.schema;

  const definitions = [
    { name: 'Role', values: ['ADMIN', 'STUDENT', 'TEACHER', 'ACCOUNTANT', 'SECRETARY', 'PARENT'], columns: [] },
    { name: 'EventType', values: ['COURSE', 'EXAM', 'EVENT'], columns: [] },
    {
      name: 'QuizStatut', values: ['BROUILLON', 'PUBLIE'],
      columns: [{ table: 'Quiz', column: 'statut', fallback: 'BROUILLON' }],
    },
    {
      name: 'CorrectionPolicy', values: ['JAMAIS', 'APRES_SOUMISSION', 'APRES_DATE_FIN', 'APRES_DELAI'],
      columns: [{ table: 'Quiz', column: 'afficherCorrection', fallback: 'APRES_SOUMISSION' }],
    },
    {
      name: 'QuestionType', values: ['QCM_UNIQUE', 'QCM_MULTIPLE', 'VRAI_FAUX', 'PROBLEME'],
      columns: [{ table: 'Question', column: 'type', fallback: 'QCM_UNIQUE' }],
    },
    {
      name: 'TentativeStatut', values: ['EN_COURS', 'SOUMIS', 'EXPIRE'],
      columns: [{ table: 'Tentative', column: 'statut', fallback: 'EN_COURS' }],
    },
  ];

  for (const definition of definitions) {
    const existing: any[] = await prisma.$queryRaw`
      SELECT 1 FROM pg_type t
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE t.typname = ${definition.name} AND t.typtype = 'e' AND n.nspname = current_schema()
    `;
    if (!existing.length) {
      const values = definition.values.map(value => `'${value}'`).join(', ');
      await prisma.$executeRawUnsafe(`CREATE TYPE "${definition.name}" AS ENUM (${values})`);
      console.log(`  ➕ Type ${definition.name} créé`);
    } else {
      const labels: any[] = await prisma.$queryRaw`
        SELECT e.enumlabel::text AS label
        FROM pg_enum e
        JOIN pg_type t ON t.oid = e.enumtypid
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = ${definition.name} AND n.nspname = current_schema()
      `;
      const known = new Set(labels.map((row) => row.label));
      for (const value of definition.values) {
        if (known.has(value)) continue;
        await prisma.$executeRawUnsafe(`ALTER TYPE "${definition.name}" ADD VALUE IF NOT EXISTS '${value}'`);
        console.log(`  ➕ Valeur ${value} ajoutée à ${definition.name}`);
      }
    }

    for (const column of definition.columns) {
      const [info]: any[] = await prisma.$queryRaw`
        SELECT udt_schema::text AS schema FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = ${column.table} AND column_name = ${column.column}
      `;
      if (!info || info.schema === currentSchema) continue;
      await prisma.$executeRawUnsafe(`ALTER TABLE "${column.table}" ALTER COLUMN "${column.column}" DROP DEFAULT`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "${column.table}" ALTER COLUMN "${column.column}" TYPE "${definition.name}" USING "${column.column}"::text::"${definition.name}"`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "${column.table}" ALTER COLUMN "${column.column}" SET DEFAULT '${column.fallback}'`);
      console.log(`  ➕ Colonne ${column.table}."${column.column}" alignée sur ${definition.name}`);
    }
  }

  const newColumns = [
    { table: 'Quiz', column: 'correctionDelayMinutes', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { table: 'Question', column: 'donnees', definition: 'TEXT' },
    { table: 'Question', column: 'travailAttendu', definition: 'TEXT' },
    { table: 'Question', column: 'reponseAttendue', definition: 'TEXT' },
    { table: 'Reponse', column: 'reponseTexte', definition: 'TEXT' },
  ];
  for (const item of newColumns) {
    const [info]: any[] = await prisma.$queryRaw`
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = ${item.table} AND column_name = ${item.column}
    `;
    if (info) continue;
    await prisma.$executeRawUnsafe(`ALTER TABLE "${item.table}" ADD COLUMN "${item.column}" ${item.definition}`);
    console.log(`  ➕ Colonne ${item.table}."${item.column}" ajoutée`);
  }

  const [optionColumn]: any[] = await prisma.$queryRaw`
    SELECT is_nullable::text AS nullable FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'Reponse' AND column_name = 'optionId'
  `;
  if (optionColumn?.nullable === 'NO') {
    await prisma.$executeRawUnsafe(`ALTER TABLE "Reponse" ALTER COLUMN "optionId" DROP NOT NULL`);
    console.log('  ➕ Colonne Reponse."optionId" rendue nullable');
  }
}

async function ensureCourseColumns() {
  // Vérifier si la table Course existe
  const tableCheck: any[] = await prisma.$queryRaw`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_name = 'Course' AND table_schema = current_schema()
    ) AS exists
  `;
  if (!tableCheck[0]?.exists) {
    console.log('⚠️ Table Course introuvable, skip colonnes pricing');
    return;
  }

  // Récupérer les colonnes existantes de la table Course
  const existingCols: any[] = await prisma.$queryRaw`
    SELECT column_name::text AS column_name FROM information_schema.columns
    WHERE table_name = 'Course' AND table_schema = current_schema()
  `;
  const existingNames = new Set(existingCols.map((c: any) => c.column_name));

  const columns: { name: string; definition: string }[] = [
    { name: 'category', definition: `TEXT DEFAULT 'Général'` },
    { name: 'registrationFee', definition: `DOUBLE PRECISION DEFAULT 45000` },
    { name: 'registrationFeeInterieur', definition: `DOUBLE PRECISION DEFAULT 35000` },
    { name: 'registrationFeeDiaspora', definition: `DOUBLE PRECISION DEFAULT 100000` },
    { name: 'monthlyFee', definition: `DOUBLE PRECISION DEFAULT 30000` },
    { name: 'monthlyFeeInterieur', definition: `DOUBLE PRECISION DEFAULT 25000` },
    { name: 'monthlyFeeOnline', definition: `DOUBLE PRECISION DEFAULT 25000` },
    { name: 'monthlyFeeBoth', definition: `DOUBLE PRECISION DEFAULT 35000` },
    { name: 'monthlyFeeDiaspora', definition: `DOUBLE PRECISION DEFAULT 35000` },
    { name: 'hasPresentiel', definition: `BOOLEAN NOT NULL DEFAULT true` },
    { name: 'hasOnline', definition: `BOOLEAN NOT NULL DEFAULT true` },
  ];

  let added = 0;
  for (const col of columns) {
    if (existingNames.has(col.name)) continue;
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "Course" ADD COLUMN "${col.name}" ${col.definition}`);
      added++;
      console.log(`  ➕ Colonne Course."${col.name}" ajoutée`);
    } catch (err: any) {
      // Erreur 42710 = duplicate column (concurrente) — ignorer
      if (err?.code !== '42710') {
        console.warn(`⚠️ [CourseColumns] Colonne ${col.name} :`, err?.message || err);
      }
    }
  }
  if (added > 0) {
    console.log(`✅ ${added} colonne(s) pricing ajoutée(s) à la table Course`);
  } else {
    console.log('✅ Toutes les colonnes pricing de la table Course existent déjà');
  }
}

/**
 * Fallback runtime : crée la table ProductImage si `prisma migrate deploy`
 * a échoué (Hostinger). Même pattern que SiteConfig / AppSettings.
 */
async function ensureProductImagesTable() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "ProductImage" (
      "id" TEXT NOT NULL,
      "productId" TEXT,
      "data" BYTEA NOT NULL,
      "mimeType" TEXT NOT NULL,
      "size" INTEGER NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "ProductImage_pkey" PRIMARY KEY ("id")
    )
  `);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "ProductImage_productId_idx" ON "ProductImage"("productId")`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "ProductImage_createdAt_idx" ON "ProductImage"("createdAt")`);
  await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ProductImage_productId_fkey'
      ) THEN
        ALTER TABLE "ProductImage"
          ADD CONSTRAINT "ProductImage_productId_fkey"
          FOREIGN KEY ("productId") REFERENCES "Product"("id")
          ON DELETE CASCADE ON UPDATE CASCADE;
      END IF;
    END $$;
  `);
  console.log('✅ Table ProductImage vérifiée/créée');
}

const app = express();
const port = process.env.PORT || 3001;
const isProduction = process.env.NODE_ENV === 'production';

// ─── Trust proxy (derrière un reverse proxy Hostinger) ────────────────────────
app.set('trust proxy', 1);

// ─── Forcer HTTPS + domaine canonique (SEO & sécurité) ────────────────────────
if (isProduction) {
  app.use((req, res, next) => {
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const host = String(req.headers.host || '').split(':')[0].toLowerCase();

    // Environnements de prévisualisation / local : ne pas rediriger
    if (host.endsWith('.hostingersite.com') || host === 'localhost' || host === '127.0.0.1') return next();

    const isSecure = req.secure || forwardedProto === 'https';
    if (!isSecure) {
      // 308 conserve la méthode HTTP (POST) et le corps de la requête
      return res.redirect(308, `https://www.exacademie.net${req.originalUrl}`);
    }

    // Apex → www (une seule version canonique indexée)
    if (host === 'exacademie.net') {
      return res.redirect(308, `https://www.exacademie.net${req.originalUrl}`);
    }

    next();
  });
}

// ─── Vérification critique des variables d'environnement ──────────────────────
if (!process.env.JWT_SECRET) {
  console.error('❌ FATAL: JWT_SECRET est manquant dans les variables d\'environnement.');
  process.exit(1);
}

// ─── Rate Limiting global ─────────────────────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: Number(process.env.GLOBAL_RATE_MAX) || 1500, // inscriptions groupées + navigation catalogue
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de requêtes. Réessayez dans 15 minutes.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100, // 100 requêtes auth par fenêtre (GET /me, login, etc.)
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // Ne compter que les échecs
  message: { error: 'Trop de tentatives. Réessayez dans 15 minutes.' },
});

const webhookLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 30, // 30 webhooks par minute
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de requêtes webhook.' },
});

const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 100, // 100 uploads par heure (20 bloquait la création d'un catalogue)
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop d\'uploads. Réessayez dans une heure.' },
});

// ─── Origines CORS autorisées ─────────────────────────────────────────────────
const defaultOrigins = [
  'https://exacademie.net',
  'https://www.exacademie.net',
  'http://exacademie.net',
  'http://www.exacademie.net',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://localhost:5174',
  'http://localhost:3000',
  'https://coral-stork-926590.hostingersite.com',
];

const envOrigins = process.env.CORS_ORIGINS?.split(',').map(s => s.trim()).filter(Boolean) || [];
const frontendUrl = process.env.FRONTEND_URL?.trim();
const allowedOrigins = Array.from(new Set([
  ...defaultOrigins,
  ...envOrigins,
  ...(frontendUrl ? [frontendUrl] : [])
]));

// ─── Security Headers (Helmet) ────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://www.googletagmanager.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      workerSrc: ["'self'", 'blob:'],
      connectSrc: [
        "'self'",
        'https://exacademie.net',
        'https://www.exacademie.net',
        'https://*.hostingersite.com',
        'https://www.google-analytics.com',
        'https://*.google-analytics.com',
        'https://*.analytics.google.com',
        'https://stats.g.doubleclick.net',
        ...(frontendUrl ? [frontendUrl] : []),
      ],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'self'"],
      upgradeInsecureRequests: isProduction ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  hsts: isProduction
    ? { maxAge: 31536000, includeSubDomains: true, preload: true }
    : false,
}));

// ─── Compression ──────────────────────────────────────────────────────────────
app.use(compression());

// ─── CORS ─────────────────────────────────────────────────────────────────────
// Doit rester AVANT la garde 503 : sinon les réponses de démarrage (et les
// préflights OPTIONS) partent sans en-têtes CORS et le navigateur les refuse.
app.use(cors({
  origin: (origin, callback) => {
    // Requêtes sans header origin (même origine, curl, serveurs)
    if (!origin) {
      return callback(null, true);
    }
    const isAllowed =
      allowedOrigins.includes(origin) ||
      origin.endsWith('.exacademie.net') ||
      origin.endsWith('.hostingersite.com') ||
      // Le navigateur d'un client distant ne peut jamais envoyer un Origin localhost :
      // autoriser n'importe quel port local est donc sûr, en dev comme en dev*Vite
      // dont le port peut dériver (5174 occupé → 5175, 5176…).
      /^https?:\/\/localhost:\d+$/.test(origin);

    if (isAllowed) {
      return callback(null, true);
    }
    console.warn(`[CORS] Origine bloquée: ${origin}`);
    // callback(null, false) refuse l'accès sans déclencher d'exception 500 interne Express
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
}));

// ─── Rate Limiting global ─────────────────────────────────────────────────────
app.use('/api', globalLimiter);

// ─── Garde de disponibilité (initialisation Prisma) ───────────────────────────
let dbReady = false;

// Le port écoute dès le lancement (voir startServer) : plus jamais d'ECONNREFUSED.
// Tant que `initDatabaseDefaults` n'est pas terminé, on répond 503 + Retry-After
// au lieu de laisser les requêtes partir vers une base pas encore prête.
app.use('/api', (_req, res, next) => {
  if (!dbReady) {
    res.set('Retry-After', '2');
    return res.status(503).json({
      error: 'Le backend est en cours de démarrage. Veuillez réessayer dans un instant.',
    });
  }
  next();
});

// ─── Webhook GeniusPay — doit être avant express.json() ───────────────────────
app.use('/api/payments/webhook', express.raw({ type: 'application/json' }), (req, _res, next) => {
  if (Buffer.isBuffer(req.body)) {
    (req as any).rawBody = req.body.toString('utf8');
    try {
      req.body = JSON.parse((req as any).rawBody);
    } catch { }
  }
  next();
});

// ─── Body parsers ─────────────────────────────────────────────────────────────
// Les bannières stockent leur image en base64 dans le body JSON : une image de
// ~1,4 Mo dépasse la limite de 2 Mo (413). Ce parser est monté AVANT le parser
// global (body-parser ignore les parsers suivants si le body est déjà parsé).
app.use('/api/banners', express.json({ limit: '8mb' }));
// Limite à 2mb par défaut — évite les attaques DoS par payload surdimensionné
// Les routes nécessitant plus (ex: signature de contrat) gèrent leur propre limite
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

// ─── Routes API ───────────────────────────────────────────────────────────────
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/receipts', receiptRoutes);
app.use('/api/testimonials', testimonialRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/evaluations', evaluationRoutes);
app.use('/api/cities', cityRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/contracts', contractRoutes);
app.use('/api/shop', shopRoutes);
app.use('/api/banners', bannerRoutes);
app.use('/api/blog', blogRoutes);
app.use('/api/siteconfig', siteConfigRoutes);
app.use('/api/app-settings', appSettingsRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/advanced', advancedRoutes);
app.use('/api/quiz', quizRoutes);
app.use('/api', chatRoutes);

// ─── Presence Tracking (online users) ────────────────────────────────────────
const onlineUsers = new Map<string, number>(); // userId -> lastHeartbeat timestamp
const PRESENCE_TIMEOUT_MS = 60_000; // 60s without heartbeat = offline

// Heartbeat endpoint: clients POST /api/presence/heartbeat every 30s
app.post('/api/presence/heartbeat', authenticateToken, (req, res) => {
  const userId = req.user?.id;
  if (userId) onlineUsers.set(userId, Date.now());
  res.json({ ok: true });
});

// GET /api/presence/online — returns list of online user IDs
app.get('/api/presence/online', authenticateToken, (req, res) => {
  const now = Date.now();
  // Clean stale entries
  for (const [uid, ts] of onlineUsers) {
    if (now - ts > PRESENCE_TIMEOUT_MS) onlineUsers.delete(uid);
  }
  res.json({ online: Array.from(onlineUsers.keys()) });
});

// GET /api/presence/status/:userId — check single user
app.get('/api/presence/status/:userId', authenticateToken, (req, res) => {
  const ts = onlineUsers.get(req.params.userId);
  const isOnline = ts ? (Date.now() - ts) < PRESENCE_TIMEOUT_MS : false;
  res.json({ online: isOnline });
});

// ─── Health Check ─────────────────────────────────────────────────────────────
// Protégé par un header secret optionnel en production
app.get('/api/health', async (req, res) => {
  // En production, on peut sécuriser avec un header secret
  const healthSecret = process.env.HEALTH_SECRET;
  if (isProduction && healthSecret) {
    const provided = req.headers['x-health-secret'];
    if (provided !== healthSecret) {
      // Retourner un statut minimal sans révéler d'infos sensibles
      try {
        await prisma.$queryRaw`SELECT 1`;
        return res.status(200).json({ status: 'ok' });
      } catch {
        return res.status(503).json({ status: 'error' });
      }
    }
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    const userCount = await prisma.user.count();
    const courseCount = await prisma.course.count();
    res.status(200).json({
      status: 'ok',
      database: 'connected',
      userCount,
      courseCount,
      message: 'Backend et base de données opérationnels',
    });
  } catch (err: any) {
    console.error('Health check DB error:', err);
    // Ne pas exposer les détails d'erreur DB en production
    res.status(500).json({
      status: 'error',
      database: 'disconnected',
      message: isProduction
        ? 'Erreur de connexion à la base de données'
        : err?.message || String(err),
    });
  }
});

// ─── Répertoires d'uploads ────────────────────────────────────────────────────
const projectRoot = process.cwd();
const rootUploads = path.resolve(projectRoot, 'uploads');
const serverUploads = path.resolve(projectRoot, 'server', 'uploads');
for (const sub of ['products', 'testimonials', 'blog', 'users', 'sessions', 'categories']) {
  fs.mkdirSync(path.join(rootUploads, sub), { recursive: true });
}

// ─── Fichiers statiques ────────────────────────────────────────────────────────
const candidateDistPaths = [
  path.resolve(projectRoot, 'dist'),
  path.resolve(__dirname, '..', 'dist'),
  path.resolve(__dirname, 'dist'),
];
const distPath = candidateDistPaths.find(p => fs.existsSync(p)) || candidateDistPaths[0];

app.use(express.static(distPath, {
  setHeaders: (res, filePath) => {
    const normalized = filePath.split(path.sep).join('/');
    if (/\.js$/.test(normalized)) res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    if (/\.css$/.test(normalized)) res.setHeader('Content-Type', 'text/css; charset=utf-8');
    if (/\.json$/.test(normalized)) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (/\.wasm$/.test(normalized)) res.setHeader('Content-Type', 'application/wasm');
    if (/\.svg$/.test(normalized)) res.setHeader('Content-Type', 'image/svg+xml');
    // Assets fingerprintés Vite (hash dans le nom) → cache immuable
    if (/\/assets\/.+\-[A-Za-z0-9_-]{8,}\./.test(normalized)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (/\/(images|icons)\//.test(normalized)) {
      // Images de marque et photos : cache d'une semaine
      res.setHeader('Cache-Control', 'public, max-age=604800');
    } else if (/\.(woff2?|ttf|eot)$/.test(normalized)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (/(index\.html|sw\.js|manifest\.json)$/.test(normalized)) {
      // Jamais de cache pour le point d'entrée et le service worker
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    }
  }
}));
// Servir aussi le dossier public/doc (contrat PDF)
const publicDocPath = path.resolve(projectRoot, 'public', 'doc');
if (fs.existsSync(publicDocPath)) {
  app.use('/doc', express.static(publicDocPath));
}
if (fs.existsSync(rootUploads)) {
  app.use('/uploads', express.static(rootUploads));
}
if (fs.existsSync(serverUploads)) {
  app.use('/uploads', express.static(serverUploads));
}
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ─── Sitemap dynamique (contenu statique + articles du journal public) ─
app.get('/sitemap.xml', async (_req, res) => {
  const site = 'https://www.exacademie.net';
  try {
    const [posts, courses, products] = await Promise.all([
      prisma.blogPost.findMany({
        where: { published: true, audience: 'PUBLIC' },
        orderBy: { createdAt: 'desc' },
        take: 500,
        select: { slug: true, updatedAt: true, createdAt: true },
      }),
      prisma.course.findMany({
        orderBy: { updatedAt: 'desc' },
        select: { id: true, updatedAt: true },
      }),
      prisma.product.findMany({
        where: { isActive: true },
        orderBy: { updatedAt: 'desc' },
        select: { id: true, updatedAt: true },
      }),
    ]);
    const staticUrls = [
      { loc: '/', priority: '1.0', changefreq: 'weekly' },
      { loc: '/catalogue', priority: '0.9', changefreq: 'weekly' },
      { loc: '/students/new', priority: '0.9', changefreq: 'monthly' },
      { loc: '/shop', priority: '0.8', changefreq: 'weekly' },
      { loc: '/actualites', priority: '0.8', changefreq: 'daily' },
      { loc: '/cgu', priority: '0.3', changefreq: 'yearly' },
      { loc: '/conditions-generales', priority: '0.3', changefreq: 'yearly' },
      { loc: '/mentions-legales', priority: '0.3', changefreq: 'yearly' },
      { loc: '/politique-de-confidentialite', priority: '0.3', changefreq: 'yearly' },
      { loc: '/preferences-cookies', priority: '0.2', changefreq: 'yearly' },
      { loc: '/accessibilite', priority: '0.2', changefreq: 'yearly' },
    ];
    const today = new Date().toISOString().split('T')[0];
    const urls = [
      ...staticUrls.map(u => `  <url><loc>${site}${u.loc}</loc><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority><lastmod>${today}</lastmod></url>`),
      ...courses.map(c => {
        const lastmod = c.updatedAt.toISOString().split('T')[0];
        return `  <url><loc>${site}/formation/${c.id}</loc><changefreq>monthly</changefreq><priority>0.8</priority><lastmod>${lastmod}</lastmod></url>`;
      }),
      ...posts.map(p => {
        const lastmod = (p.updatedAt || p.createdAt).toISOString().split('T')[0];
        return `  <url><loc>${site}/actualites/${p.slug}</loc><changefreq>monthly</changefreq><priority>0.7</priority><lastmod>${lastmod}</lastmod></url>`;
      }),
      ...products.map(p => {
        const lastmod = p.updatedAt.toISOString().split('T')[0];
        return `  <url><loc>${site}/shop/product/${p.id}</loc><changefreq>weekly</changefreq><priority>0.6</priority><lastmod>${lastmod}</lastmod></url>`;
      }),
    ];
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`);
  } catch (error) {
    console.error('Sitemap generation error:', error);
    // Repli statique
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://www.exacademie.net/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n  <url><loc>https://www.exacademie.net/actualites</loc><changefreq>daily</changefreq><priority>0.8</priority></url>\n</urlset>`);
  }
});

// Flux RSS → redirection vers le RSS du journal public
app.get('/rss.xml', (_req, res) => res.redirect(301, '/api/blog/public/rss.xml'));

// ─── Images produit servies depuis la base (hors /api) ───────────────────────
// Avant le fallback SPA : ces URLs n'ont pas d'extension et seraient
// autrement interceptées par la réécriture vers index.html.
app.use('/media', mediaRoutes);

// ─── Fallback SPA ─────────────────────────────────────────────────────────────
// IMPORTANT : un fichier statique manquant ne doit JAMAIS renvoyer index.html
// (sinon le navigateur refuse le module .js → "Failed to fetch dynamically
// imported module" après chaque déploiement). On répond 404 franc.
const STATIC_FILE_PATTERN = /\.(js|mjs|css|map|json|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|eot|mp4|webm|pdf|txt|xml|wasm|webmanifest)$/i;

app.use((req, res, next) => {
  if (req.method !== 'GET') return next();
  if (req.path.startsWith('/api/')) return next();
  if (STATIC_FILE_PATTERN.test(req.path)) {
    res.status(404).type('text/plain').send('Not found');
    return;
  }
  const indexPath = path.join(distPath, 'index.html');
  if (fs.existsSync(indexPath)) {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    return res.sendFile(indexPath);
  }
  next();
});

// ─── Initialisation de la base de données ────────────────────────────────────
async function initDatabaseDefaults() {
  try {
    console.log('🔄 Établissement de la connexion Prisma...');
    await prisma.$connect();
    console.log('✅ Connexion Prisma active.');

    await ensureCurrentSchemaEnums();

    // Initialiser les tables de sessions personnalisées en toute sécurité
    await ensureSessionTables();

    // Initialiser la table Category si elle n'existe pas
    await ensureCategoryTable();

    // Ajouter les colonnes manquantes à la table Course (migration manquante)
    try {
      await ensureCourseColumns();
    } catch (e: any) {
      console.error('⚠️ [CourseColumns] Échec de la migration initiale:', e?.message || e);
      console.log('ℹ️ [CourseColumns] Le lazy migration dans getAllCourses ajoutera les colonnes manquantes au premier appel');
    }

    // Contrat en attente de signature : signatureData / signedAt doivent être nullables
    await ensureContractNullableColumns();

    // Fonctionnalités blog (vues, notes 5★, abonnés alertes, images en base)
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "BlogPost" ADD COLUMN IF NOT EXISTS "views" INTEGER NOT NULL DEFAULT 0`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "BlogPost" ADD COLUMN IF NOT EXISTS "titleStyle" TEXT`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "BlogPost" ADD COLUMN IF NOT EXISTS "audience" TEXT NOT NULL DEFAULT 'MEMBERS'`);
      await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "BlogPost_audience_idx" ON "BlogPost"("audience")`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "discountAmount" DOUBLE PRECISION`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "discountNote" TEXT`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "discountDate" TIMESTAMP(3)`);
      await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "Conversation" (
        "id" TEXT PRIMARY KEY, "title" TEXT, "type" TEXT NOT NULL DEFAULT 'DIRECT',
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "ConversationMember" (
        "id" TEXT PRIMARY KEY,
        "conversationId" TEXT NOT NULL REFERENCES "Conversation"("id") ON DELETE CASCADE,
        "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
        "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "ConversationMember_conversationId_userId_key" ON "ConversationMember"("conversationId", "userId")`);
      await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "Message" (
        "id" TEXT PRIMARY KEY,
        "conversationId" TEXT NOT NULL REFERENCES "Conversation"("id") ON DELETE CASCADE,
        "senderId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
        "content" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "editedAt" TIMESTAMP(3)`);
      await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "MessageAttachment" (
        "id" TEXT PRIMARY KEY,
        "messageId" TEXT NOT NULL REFERENCES "Message"("id") ON DELETE CASCADE,
        "fileName" TEXT NOT NULL, "mimeType" TEXT NOT NULL, "data" BYTEA NOT NULL, "size" INTEGER NOT NULL
      )`);
      await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "HiddenMessage" (
        "id" TEXT PRIMARY KEY,
        "messageId" TEXT NOT NULL REFERENCES "Message"("id") ON DELETE CASCADE,
        "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE
      )`);
      await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "HiddenMessage_messageId_userId_key" ON "HiddenMessage"("messageId", "userId")`);
      await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "HiddenMessage_userId_idx" ON "HiddenMessage"("userId")`);
      await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "LibraryDocument" (
        "id" TEXT PRIMARY KEY, "title" TEXT NOT NULL, "description" TEXT, "courseId" TEXT, "courseTitle" TEXT,
        "fileName" TEXT NOT NULL, "mimeType" TEXT NOT NULL, "data" BYTEA NOT NULL, "size" INTEGER NOT NULL,
        "uploadedById" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "Contract" ADD COLUMN IF NOT EXISTS "contractDocumentId" TEXT`);
      await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "ContractDocument" (
        "id" TEXT PRIMARY KEY, "fileName" TEXT NOT NULL, "mimeType" TEXT NOT NULL, "data" BYTEA NOT NULL,
        "size" INTEGER NOT NULL, "version" INTEGER NOT NULL DEFAULT 1, "uploadedById" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "BlogRating" (
        "id" TEXT PRIMARY KEY,
        "postId" TEXT NOT NULL REFERENCES "BlogPost"("id") ON DELETE CASCADE,
        "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
        "rating" INTEGER NOT NULL CHECK ("rating" BETWEEN 1 AND 5),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "BlogRating_postId_userId_key" ON "BlogRating"("postId", "userId")`);
      await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "BlogRating_postId_idx" ON "BlogRating"("postId")`);
      await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "BlogSubscriber" (
        "id" TEXT PRIMARY KEY,
        "email" TEXT UNIQUE NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "BlogImage" (
        "id" TEXT PRIMARY KEY,
        "mimeType" TEXT NOT NULL,
        "data" BYTEA NOT NULL,
        "size" INTEGER NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      console.log('✅ Colonnes/tables blog vérifiées/créées');
    } catch (e: any) {
      console.error('⚠️ [BlogFeatures] Échec fallback blog:', e?.message || e);
    }

    // Aligner les échéances mensualités sur le 05 (règle métier de la liste étudiants)
    await normalizeSubscriptionDueDates();

    // Créer la table PendingRegistration si elle n'existe pas
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "PendingRegistration" (
        "id" TEXT NOT NULL,
        "token" TEXT NOT NULL,
        "email" TEXT NOT NULL,
        "passwordHash" TEXT NOT NULL,
        "name" TEXT,
        "telephone" TEXT,
        "pays" TEXT,
        "ville" TEXT,
        "courseIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
        "mode" TEXT,
        "coursParticuliers" BOOLEAN NOT NULL DEFAULT false,
        "monthlyAmount" DOUBLE PRECISION,
        "dateNaissance" TEXT,
        "geniusPhone" TEXT,
        "expiresAt" TIMESTAMP(3) NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "PendingRegistration_pkey" PRIMARY KEY ("id")
      )
    `);
    await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "PendingRegistration_token_key" ON "PendingRegistration"("token")`);
    console.log('✅ Table PendingRegistration vérifiée/créée');

    // Créer la table SiteConfig si elle n'existe pas
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "SiteConfig" (
        "id" TEXT NOT NULL,
        "key" TEXT NOT NULL DEFAULT 'home',
        "content" TEXT NOT NULL DEFAULT '{}',
        "updatedAt" TIMESTAMP(3) NOT NULL,
        CONSTRAINT "SiteConfig_pkey" PRIMARY KEY ("id")
      )
    `);
    await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "SiteConfig_key_key" ON "SiteConfig"("key")`);
    await prisma.siteConfig.upsert({
      where: { key: 'home' },
      update: {},
      create: { key: 'home', content: '{}' },
    });
    console.log('✅ Table SiteConfig vérifiée/créée');

    // Créer la table AppSettings si elle n'existe pas
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "AppSettings" (
        "id" TEXT NOT NULL,
        "key" TEXT NOT NULL DEFAULT 'global',
        "additionalCourseAmount" DOUBLE PRECISION NOT NULL DEFAULT 10000,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "AppSettings_pkey" PRIMARY KEY ("id")
      )
    `);
    await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "AppSettings_key_key" ON "AppSettings"("key")`);
    await prisma.appSettings.upsert({
      where: { key: 'global' },
      update: {},
      create: { key: 'global', additionalCourseAmount: 10000 },
    });
    console.log('✅ Table AppSettings vérifiée/créée');

    // Table ProductImage (images produit en base) + migration des anciennes
    // images encore présentes sur disque (perdues à chaque déploiement Hostinger).
    await ensureProductImagesTable();
    try {
      await backfillProductImages();
    } catch (e: any) {
      console.error('⚠️ [BackfillImages] Échec :', e?.message || e);
    }

    // Créer les bannières « À la une » par défaut en base (pas de contenu en dur
    // côté front) — modifiables depuis le tableau de bord (Actualités À la une).
    // On ne seed que si aucune bannière « À la une » n'a sa propre image
    // (les bannières boutique sans image propre ne peuplent pas le carrousel).
    const featuredWithImage = await prisma.shopBanner.count({
      where: { featured: true, isActive: true, imageUrl: { not: null } },
    });
    if (featuredWithImage === 0) {
      const defaultHomeBanners = [
        { title: 'Sessions Préparatoires aux Concours Directs', subtitle: 'Inscriptions ouvertes pour toutes les filières', imageUrl: '/images/image2.jpeg', displayOrder: 1 },
        { title: 'Encadrement par les Magistrats et Formateurs Experts', subtitle: 'Méthodologie et sujets types décryptés', imageUrl: '/images/image1.jpeg', displayOrder: 2 },
        { title: 'Formations En ligne & Présentiel', subtitle: 'Cours du soir, week-ends et suivi sur mesure', imageUrl: '/images/image3.jpeg', displayOrder: 3 },
        { title: "Excellence Académie à vos côtés", subtitle: "L'école de référence pour votre réussite", imageUrl: '/images/images4.jpeg', displayOrder: 4 },
      ];
      for (const b of defaultHomeBanners) {
        await prisma.shopBanner.create({ data: { ...b, featured: true, isActive: true } });
      }
      console.log('✅ Bannières « À la une » par défaut créées en base');
    }

    // Seed des villes (Cote d'Ivoire + Afrique + Europe)
    const cityCount = await prisma.city.count();
    if (cityCount === 0) {
      console.log('🔄 Initialisation des villes par défaut...');
      const CI_DEFAULT = "Cote d'Ivoire";
      const defaultCities = [
        // CI
        { name: 'Abidjan', country: CI_DEFAULT }, { name: 'Bouake', country: CI_DEFAULT },
        { name: 'Yamoussoukro', country: CI_DEFAULT }, { name: 'Daloa', country: CI_DEFAULT },
        { name: 'Korhogo', country: CI_DEFAULT }, { name: 'Divo', country: CI_DEFAULT },
        { name: 'Man', country: CI_DEFAULT }, { name: 'San Pedro', country: CI_DEFAULT },
        { name: 'Gagnoa', country: CI_DEFAULT }, { name: 'Abengourou', country: CI_DEFAULT },
        { name: 'Dimbokro', country: CI_DEFAULT }, { name: 'Bouna', country: CI_DEFAULT },
        { name: 'Bingerville', country: CI_DEFAULT }, { name: 'Grand-Bassam', country: CI_DEFAULT },
        { name: 'Cocody', country: CI_DEFAULT }, { name: 'Marcory', country: CI_DEFAULT },
        { name: 'Plateau', country: CI_DEFAULT }, { name: 'Treichville', country: CI_DEFAULT },
        { name: 'Abobo', country: CI_DEFAULT }, { name: 'Koumassi', country: CI_DEFAULT },
        { name: 'Port-Bouet', country: CI_DEFAULT }, { name: 'Anyama', country: CI_DEFAULT },
        { name: 'Adjamé', country: CI_DEFAULT }, { name: 'Bondoukou', country: CI_DEFAULT },
        { name: 'Boundiali', country: CI_DEFAULT }, { name: 'Ferke', country: CI_DEFAULT },
        { name: 'Guiglo', country: CI_DEFAULT }, { name: 'Issia', country: CI_DEFAULT },
        { name: 'Jacqueville', country: CI_DEFAULT }, { name: 'Katiola', country: CI_DEFAULT },
        { name: 'Lakota', country: CI_DEFAULT }, { name: 'Odienne', country: CI_DEFAULT },
        { name: 'Oumé', country: CI_DEFAULT }, { name: 'Séguéla', country: CI_DEFAULT },
        { name: 'Sinfra', country: CI_DEFAULT }, { name: 'Touba', country: CI_DEFAULT },
        { name: 'Vavoua', country: CI_DEFAULT }, { name: 'Zuenoula', country: CI_DEFAULT },
        // Afrique
        { name: 'Dakar', country: 'Senegal' }, { name: 'Bamako', country: 'Mali' },
        { name: 'Ouagadougou', country: 'Burkina Faso' }, { name: 'Cotonou', country: 'Benin' },
        { name: 'Lomé', country: 'Togo' }, { name: 'Accra', country: 'Ghana' },
        { name: 'Lagos', country: 'Nigeria' }, { name: 'Yaoundé', country: 'Cameroun' },
        { name: 'Libreville', country: 'Gabon' },
        // Europe
        { name: 'Paris', country: 'France' }, { name: 'Lyon', country: 'France' },
        { name: 'Marseille', country: 'France' }, { name: 'Bruxelles', country: 'Belgique' },
        { name: 'Genève', country: 'Suisse' }, { name: 'Berlin', country: 'Allemagne' },
        { name: 'Rome', country: 'Italie' }, { name: 'Madrid', country: 'Espagne' },
        { name: 'Lisbonne', country: 'Portugal' }, { name: 'Londres', country: 'Royaume-Uni' },
        { name: 'Amsterdam', country: 'Pays-Bas' }, { name: 'Luxembourg', country: 'Luxembourg' },
      ];
      for (const c of defaultCities) {
        await prisma.city.upsert({ where: { name: c.name }, update: {}, create: c });
      }
      console.log(`✅ ${defaultCities.length} villes par défaut créées`);
    }

    const adminExists = await prisma.user.findUnique({
      where: { email: 'admin@excellence.ci' },
    });

    if (!adminExists) {
      console.log('🔄 Initialisation des comptes par défaut en cours...');
      // Générer un mot de passe aléatoire fort pour le compte admin initial
      const initialPassword = process.env.ADMIN_INITIAL_PASSWORD;
      if (!initialPassword) {
        console.warn(
          '⚠️  ADMIN_INITIAL_PASSWORD non défini dans .env. ' +
          'Le compte admin ne sera PAS créé automatiquement. ' +
          'Ajoutez ADMIN_INITIAL_PASSWORD dans votre .env puis redémarrez.'
        );
        return;
      }
      const password = await bcrypt.hash(initialPassword, 12);
      const defaultUsers = [
        { email: 'admin@excellence.ci', name: 'Administrateur', role: 'ADMIN' as const, password },
        { email: 'accountant@excellence.ci', name: 'Comptable', role: 'ACCOUNTANT' as const, password },
        { email: 'teacher@excellence.ci', name: 'Enseignant', role: 'TEACHER' as const, password },
        { email: 'student@excellence.ci', name: 'Étudiant Test', role: 'STUDENT' as const, password },
      ];
      for (const u of defaultUsers) {
        await prisma.user.upsert({
          where: { email: u.email },
          update: {},
          create: u,
        });
      }
      // Ne PAS logger le mot de passe
      console.log('✅ Comptes par défaut créés. Mot de passe : voir ADMIN_INITIAL_PASSWORD dans .env');
    }

    const courseCount = await prisma.course.count();
    if (courseCount === 0) {
      console.log('🔄 Initialisation des formations par défaut...');
      await seedFormations();
      console.log('✅ Formations par défaut créées avec succès');
    }
  } catch (err) {
    console.error('Erreur initialisation admin / formations :', err);
  } finally {
    dbReady = true;
    startQuizExpiryWorker();
    console.log('✅ Backend prêt à recevoir les requêtes API.');
  }
}

// ─── Keep-Alive Neon (connexion poolée maintenue chaude) ─────────────────────
async function keepAlive() {
  const t0 = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    const ms = Date.now() - t0;
    if (ms > 1000) console.log(`[Neon Keep-Alive] OK (${ms}ms)`);
  } catch (err: any) {
    console.warn('⚠️ [Neon Keep-Alive] Ping DB :', err?.message || err?.code || String(err));
  }
}

// ─── Gestionnaire d'erreurs (doit rester en DERNIER de la chaîne) ────────────
// Multer, body-parser et les erreurs async atterrissent ici → réponse JSON au
// lieu du HTML 500 qui faisait échouer les toasts côté front.
app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(err);

  // Payload JSON trop volumineux (express.json, express.raw)
  if (err?.type === 'entity.too.large' || err?.status === 413 || err?.statusCode === 413) {
    return res.status(413).json({ error: 'Contenu trop volumineux. Réduisez la taille de l\'image ou du fichier.' });
  }
  // Corps JSON malformé
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Corps de requête JSON invalide.' });
  }
  // Multer : limite de taille / champ de fichier inattendu
  if (err?.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Image trop volumineuse (5 Mo maximum).' });
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ error: 'Fichier inattendu dans la requête.' });
    }
    return res.status(400).json({ error: err.message || 'Erreur lors de l\'upload.' });
  }
  // Erreurs 4xx explicitement marquées (ex: fileFilter multer → err.status = 400)
  const status = err?.status || err?.statusCode;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return res.status(status).json({ error: err.message || 'Requête invalide.' });
  }

  console.error('Erreur serveur non gérée:', err);
  res.status(500).json({ error: 'Erreur interne du serveur.' });
});

// ─── Démarrage du serveur ─────────────────────────────────────────────────────
// Crucial : on écoute le port IMMÉDIATEMENT, sans attendre l'init DB.
// Sinon, pendant les secondes d'initialisation (allers-retours Neon ~5s chacun),
// le port 3001 est fermé → le proxy Vite reçoit ECONNREFUSED →
// "Erreur de connexion au serveur" côté front. Le garde 503 ci-dessus couvre ce
// laps de temps avec une vraie réponse HTTP.
app.listen(port, () => {
  console.log(`🚀 Serveur démarré sur le port ${port} [${isProduction ? 'PRODUCTION' : 'DÉVELOPPEMENT'}]`);

  // Warm-up : ping immédiat pour réveiller la connexion Neon poolée
  keepAlive();
  // Puis ping toutes les 3 minutes pour la maintenir chaude
  setInterval(keepAlive, 180 * 1000);

  // Initialisation de la base + comptes/formations par défaut (en arrière-plan)
  initDatabaseDefaults();
}).on('error', (err: any) => {
  if (err?.code === 'EADDRINUSE') {
    console.error(`❌ Le port ${port} est déjà utilisé. Un autre process écoute déjà dessus ?`);
  } else {
    console.error('❌ Erreur au démarrage du serveur:', err);
  }
  process.exit(1);
});
