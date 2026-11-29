import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticateToken, requireRole } from '../middleware/authMiddleware';
import {
  chatUpload, listContactableUsers, listConversations, createConversation, listMessages,
  postMessage, uploadChatAttachment, downloadAttachment, editMessage, deleteMessage, deleteConversation,
} from '../controllers/conversationController';
import { libraryUpload, listLibraryDocuments, uploadLibraryDocument, downloadLibraryDocument, deleteLibraryDocument } from '../controllers/libraryController';

const router = Router();

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de messages. Réessayez dans une minute.' },
});

// Messagerie
router.get('/conversations/users', authenticateToken, listContactableUsers);
router.get('/conversations', authenticateToken, listConversations);
router.post('/conversations', authenticateToken, createConversation);
router.delete('/conversations/:id', authenticateToken, deleteConversation);
router.get('/conversations/:id/messages', authenticateToken, listMessages);
router.post('/conversations/:id/messages', authenticateToken, chatLimiter, postMessage);
router.patch('/conversations/:conversationId/messages/:messageId', authenticateToken, chatLimiter, editMessage);
router.delete('/conversations/:conversationId/messages/:messageId', authenticateToken, chatLimiter, deleteMessage);
router.post('/conversations/:id/attachments', authenticateToken, chatLimiter, chatUpload.single('file'), uploadChatAttachment);
router.get('/conversations/attachments/:id/download', authenticateToken, downloadAttachment);

// Bibliothèque
router.get('/library', authenticateToken, requireRole(['ADMIN', 'TEACHER', 'SECRETARY', 'ACCOUNTANT', 'STUDENT']), listLibraryDocuments);
router.post('/library', authenticateToken, requireRole(['ADMIN', 'TEACHER', 'SECRETARY', 'ACCOUNTANT']), libraryUpload.single('file'), uploadLibraryDocument);
router.get('/library/:id/download', authenticateToken, requireRole(['ADMIN', 'TEACHER', 'SECRETARY', 'ACCOUNTANT', 'STUDENT']), downloadLibraryDocument);
router.delete('/library/:id', authenticateToken, requireRole(['ADMIN', 'TEACHER', 'SECRETARY', 'ACCOUNTANT']), deleteLibraryDocument);

export default router;
