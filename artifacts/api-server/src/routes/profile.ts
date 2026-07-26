import { db, matchRecordsTable, playerProfilesTable } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { Router, type IRouter, type Request, type Response } from 'express';

const router: IRouter = Router();

router.get('/profile', async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const rows = await db
    .select()
    .from(playerProfilesTable)
    .where(eq(playerProfilesTable.userId, req.user.id));
  if (rows.length === 0) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }
  res.json({ profile: rows[0].profile });
});

router.put('/profile', async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const { profile } = req.body as { profile: unknown };
  if (!profile || typeof profile !== 'object') {
    res.status(400).json({ error: 'profile must be an object' });
    return;
  }
  await db
    .insert(playerProfilesTable)
    .values({ userId: req.user.id, profile: profile as Record<string, unknown> })
    .onConflictDoUpdate({
      target: playerProfilesTable.userId,
      set: { profile: profile as Record<string, unknown>, updatedAt: new Date() },
    });
  res.json({ ok: true });
});

router.post('/matches', async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const { mode, ruleId, winner, score, stats, rewards } = req.body as {
    mode: string;
    ruleId: string;
    winner: string;
    score: string;
    stats: unknown;
    rewards: unknown;
  };
  if (!mode || !ruleId || !winner || !score) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }
  await db.insert(matchRecordsTable).values({
    userId: req.user.id,
    mode,
    ruleId,
    winner,
    score,
    stats: (stats ?? {}) as Record<string, unknown>,
    rewards: (Array.isArray(rewards) ? rewards : []) as string[],
  });
  res.status(201).json({ ok: true });
});

export default router;
