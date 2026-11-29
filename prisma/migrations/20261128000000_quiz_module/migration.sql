-- Module Quiz / Évaluation — migration non destructive
-- Les tables Exam / ExamAttempt existantes sont conservées telles quelles.

-- Types ENUM (idempotents) — doivent exister avant les tables.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'QuizStatut') THEN
    CREATE TYPE "QuizStatut" AS ENUM ('BROUILLON', 'PUBLIE');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CorrectionPolicy') THEN
    CREATE TYPE "CorrectionPolicy" AS ENUM ('JAMAIS', 'APRES_SOUMISSION', 'APRES_DATE_FIN');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'QuestionType') THEN
    CREATE TYPE "QuestionType" AS ENUM ('QCM_UNIQUE', 'QCM_MULTIPLE', 'VRAI_FAUX');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TentativeStatut') THEN
    CREATE TYPE "TentativeStatut" AS ENUM ('EN_COURS', 'SOUMIS', 'EXPIRE');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "Quiz" (
  "id" TEXT PRIMARY KEY,
  "courseId" TEXT NOT NULL,
  "titre" TEXT NOT NULL,
  "description" TEXT,
  "instructions" TEXT,
  "dureeMinutes" INTEGER NOT NULL DEFAULT 30,
  "dateDebut" TIMESTAMP(3) NOT NULL,
  "dateFin" TIMESTAMP(3) NOT NULL,
  "notePassage" DOUBLE PRECISION NOT NULL DEFAULT 10,
  "tentativesMax" INTEGER NOT NULL DEFAULT 1,
  "melangerQuestions" BOOLEAN NOT NULL DEFAULT false,
  "melangerOptions" BOOLEAN NOT NULL DEFAULT false,
  "afficherCorrection" "CorrectionPolicy" NOT NULL DEFAULT 'APRES_SOUMISSION',
  "statut" "QuizStatut" NOT NULL DEFAULT 'BROUILLON',
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Quiz_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Quiz_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Quiz_courseId_idx" ON "Quiz"("courseId");
CREATE INDEX IF NOT EXISTS "Quiz_statut_dateDebut_dateFin_idx" ON "Quiz"("statut", "dateDebut", "dateFin");

CREATE TABLE IF NOT EXISTS "Question" (
  "id" TEXT PRIMARY KEY,
  "quizId" TEXT NOT NULL,
  "type" "QuestionType" NOT NULL DEFAULT 'QCM_UNIQUE',
  "enonce" TEXT NOT NULL,
  "explication" TEXT,
  "points" DOUBLE PRECISION NOT NULL DEFAULT 1,
  "ordre" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Question_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "Quiz"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Question_quizId_ordre_idx" ON "Question"("quizId", "ordre");

CREATE TABLE IF NOT EXISTS "Option" (
  "id" TEXT PRIMARY KEY,
  "questionId" TEXT NOT NULL,
  "texte" TEXT NOT NULL,
  "estCorrecte" BOOLEAN NOT NULL DEFAULT false,
  "ordre" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "Option_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Option_questionId_ordre_idx" ON "Option"("questionId", "ordre");

CREATE TABLE IF NOT EXISTS "Tentative" (
  "id" TEXT PRIMARY KEY,
  "quizId" TEXT NOT NULL,
  "etudiantId" TEXT NOT NULL,
  "debutReel" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finPrevue" TIMESTAMP(3) NOT NULL,
  "soumisLe" TIMESTAMP(3),
  "statut" "TentativeStatut" NOT NULL DEFAULT 'EN_COURS',
  "score" DOUBLE PRECISION,
  "scoreMax" DOUBLE PRECISION,
  "reussi" BOOLEAN NOT NULL DEFAULT false,
  "activeKey" TEXT,
  "questionOrder" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "optionOrder" JSONB,
  "tabSwitches" INTEGER NOT NULL DEFAULT 0,
  "lastHeartbeat" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Tentative_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "Quiz"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Tentative_etudiantId_fkey" FOREIGN KEY ("etudiantId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Tentative_activeKey_key" ON "Tentative"("activeKey");
CREATE INDEX IF NOT EXISTS "Tentative_quizId_etudiantId_idx" ON "Tentative"("quizId", "etudiantId");
CREATE INDEX IF NOT EXISTS "Tentative_statut_finPrevue_idx" ON "Tentative"("statut", "finPrevue");

CREATE TABLE IF NOT EXISTS "Reponse" (
  "id" TEXT PRIMARY KEY,
  "tentativeId" TEXT NOT NULL,
  "questionId" TEXT NOT NULL,
  "optionId" TEXT NOT NULL,
  "reponduLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Reponse_tentativeId_fkey" FOREIGN KEY ("tentativeId") REFERENCES "Tentative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Reponse_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Reponse_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "Option"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Reponse_tentativeId_questionId_optionId_key" ON "Reponse"("tentativeId", "questionId", "optionId");
CREATE INDEX IF NOT EXISTS "Reponse_tentativeId_idx" ON "Reponse"("tentativeId");
