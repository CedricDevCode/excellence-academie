import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { getUsers, createUser, updateUser, deleteUser, updateMyProfile } from '../controllers/userController';
import { initStudentEditOtp, resendStudentEditOtp, confirmStudentEditOtp } from '../controllers/studentEditController';
import { authenticateToken, requireRole } from '../middleware/authMiddleware';
import prisma from '../utils/prisma';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const userUploadsDir = path.join(__dirname, '..', 'uploads', 'users');
fs.mkdirSync(userUploadsDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, userUploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (_req, file, cb) => {
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Format invalide. Seules les images (JPEG, PNG, WebP, GIF) sont autorisées.'));
    }
  },
});

const router = Router();

router.use(authenticateToken);

router.put('/me', updateMyProfile);
router.post('/me/image', upload.single('image'), async (req: Request, res: Response) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Aucun fichier uploadé' });
    const imageUrl = `/uploads/users/${req.file.filename}`;
    await prisma.user.update({ where: { id: req.user.id }, data: { image: imageUrl } });
    res.json({ url: imageUrl });
  } catch (error) {
    console.error('Error uploading profile image:', error);
    res.status(500).json({ error: "Erreur lors de l'upload de l'image" });
  }
});
router.get('/', requireRole(['ADMIN']), getUsers);
router.post('/', requireRole(['ADMIN']), createUser);
router.post('/:id/edit-otp/init', requireRole(['ADMIN']), initStudentEditOtp);
router.post('/:id/edit-otp/resend', requireRole(['ADMIN']), resendStudentEditOtp);
router.post('/:id/edit-otp/confirm', requireRole(['ADMIN']), confirmStudentEditOtp);
router.put('/:id', requireRole(['ADMIN']), updateUser);
router.delete('/:id', requireRole(['ADMIN']), deleteUser);

export default router;
