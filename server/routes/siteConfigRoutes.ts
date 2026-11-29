import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { getPublicConfig, getConfig, updateConfig } from '../controllers/siteConfigController';
import { authenticateToken, requireRole } from '../middleware/authMiddleware';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const brandingDir = path.join(__dirname, '..', 'uploads', 'branding');
fs.mkdirSync(brandingDir, { recursive: true });

const logoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, brandingDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      cb(null, `logo-${crypto.randomUUID()}${ext}`);
    },
  }),
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Seules les images sont acceptées'));
    }
    cb(null, true);
  },
  limits: { fileSize: 5 * 1024 * 1024 },
});

const router = Router();

// Public
router.get('/public', getPublicConfig);

// Admin (ADMIN uniquement)
router.get('/', authenticateToken, requireRole(['ADMIN']), getConfig);
router.put('/', authenticateToken, requireRole(['ADMIN']), updateConfig);
router.post('/logo', authenticateToken, requireRole(['ADMIN']), logoUpload.single('logo'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'Image requise' });
  }
  res.status(201).json({ url: `/uploads/branding/${req.file.filename}` });
});

export default router;
