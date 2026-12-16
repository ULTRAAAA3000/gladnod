import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { listNotices, markRead, unreadCount } from '../lib/notify';
import { rateLimit, requireUser } from '../lib/security';

const notices = new Hono<AppEnv>();
notices.use('*', requireUser, rateLimit('RL_API', 'app'));

notices.get('/', async (c) => {
  const id = c.get('user')!.id;
  return c.json({ notices: await listNotices(c.env, id), unread: await unreadCount(c.env, id) });
});

notices.get('/count', async (c) => c.json({ unread: await unreadCount(c.env, c.get('user')!.id) }));

notices.post('/read', async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const id = typeof b.id === 'string' && /^[A-Za-z0-9_-]{10,40}$/.test(b.id) ? b.id : undefined;
  await markRead(c.env, c.get('user')!.id, id);
  return c.json({ ok: true });
});

export default notices;
