import prisma from './utils/prisma';

const day = 24 * 3600_000;

async function main() {
  const course = await prisma.course.findFirst({ orderBy: { createdAt: 'asc' } });
  if (!course) {
    console.log('Aucune formation trouvée : lancez d’abord le seed des formations.');
    return;
  }
  const now = Date.now();
  const definitions = [
    {
      titre: 'Évaluation de démonstration — À venir',
      debut: new Date(now + 2 * day),
      fin: new Date(now + 9 * day),
      statut: 'PUBLIE' as const,
    },
    {
      titre: 'Évaluation de démonstration — Ouverte',
      debut: new Date(now - day),
      fin: new Date(now + 6 * day),
      statut: 'PUBLIE' as const,
    },
    {
      titre: 'Évaluation de démonstration — Terminée',
      debut: new Date(now - 10 * day),
      fin: new Date(now - 3 * day),
      statut: 'PUBLIE' as const,
    },
  ];

  for (const [index, definition] of definitions.entries()) {
    const existing = await prisma.quiz.findFirst({ where: { titre: definition.titre } });
    if (existing) continue;
    await prisma.quiz.create({
      data: {
        courseId: course.id,
        titre: definition.titre,
        description: 'Quiz de démonstration généré automatiquement pour tester le module.',
        instructions: 'Répondez aux questions dans le temps imparti. Bonne chance !',
        dureeMinutes: 20,
        dateDebut: definition.debut,
        dateFin: definition.fin,
        notePassage: 10,
        tentativesMax: 2,
        melangerQuestions: false,
        melangerOptions: false,
        afficherCorrection: 'APRES_SOUMISSION',
        statut: definition.statut,
        questions: {
          create: [
            {
              type: 'QCM_UNIQUE',
              enonce: `Question de démonstration ${index + 1} — quel est le bon choix ?`,
              explication: 'Le choix A est le bon.',
              points: 2,
              ordre: 0,
              options: {
                create: [
                  { texte: 'Bonne réponse', estCorrecte: true, ordre: 0 },
                  { texte: 'Distracteur plausible', estCorrecte: false, ordre: 1 },
                  { texte: 'Autre distracteur', estCorrecte: false, ordre: 2 },
                ],
              },
            },
            {
              type: 'VRAI_FAUX',
              enonce: 'Excellence Académie prépare aux concours administratifs.',
              explication: 'Vrai : l’établissement prépare notamment aux concours de la Magistrature et de l’ENA.',
              points: 1,
              ordre: 1,
              options: {
                create: [
                  { texte: 'Vrai', estCorrecte: true, ordre: 0 },
                  { texte: 'Faux', estCorrecte: false, ordre: 1 },
                ],
              },
            },
          ],
        },
      },
    });
    console.log(`✅ ${definition.titre}`);
  }
}

main()
  .catch((error) => { console.error(error); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
