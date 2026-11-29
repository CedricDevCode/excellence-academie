-- Génération IA depuis PDF — non destructif
CREATE TABLE IF NOT EXISTS "QuizDocument" (
  "id" TEXT PRIMARY KEY,
  "quizId" TEXT,
  "courseId" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "data" BYTEA NOT NULL,
  "size" INTEGER NOT NULL,
  "pageCount" INTEGER NOT NULL DEFAULT 0,
  "uploadedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "QuizDocument_courseId_idx" ON "QuizDocument"("courseId");
CREATE INDEX IF NOT EXISTS "QuizDocument_uploadedById_idx" ON "QuizDocument"("uploadedById");

CREATE TABLE IF NOT EXISTS "GenerationJob" (
  "id" TEXT PRIMARY KEY,
  "quizId" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'EN_ATTENTE',
  "progress" INTEGER NOT NULL DEFAULT 0,
  "questionCount" INTEGER NOT NULL DEFAULT 10,
  "types" JSONB NOT NULL,
  "difficulty" TEXT NOT NULL DEFAULT 'moyen',
  "language" TEXT NOT NULL DEFAULT 'fr',
  "pageFrom" INTEGER,
  "pageTo" INTEGER,
  "generatedCount" INTEGER NOT NULL DEFAULT 0,
  "tokens" INTEGER NOT NULL DEFAULT 0,
  "costEstimate" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "error" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "GenerationJob_createdById_createdAt_idx" ON "GenerationJob"("createdById", "createdAt");
CREATE INDEX IF NOT EXISTS "GenerationJob_quizId_idx" ON "GenerationJob"("quizId");

ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "sourcePage" INTEGER;
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "sourceExtrait" TEXT;
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "generated" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "difficulte" TEXT;
