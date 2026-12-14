import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { sendTelegramMessage } from '../utils/telegram.js';
import { z } from 'zod';
import { requireAdmin } from '../routes/admin.js';
import { authMiddleware, optionalAuth } from '../middleware/jwt.js';
import { createLogger } from '../utils/logger.js';
import { getBotWebhookUrl, sendBotWebhook } from '../lib/botWebhook.js';
import { signGuestToken, verifyGuestToken } from '../lib/tokens.js';

const router = Router();
const logger = createLogger('leads');
const PAGE_LIMIT = 50;

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const leadSchema = z.object({
  objectId: z.string().min(1).max(100),
  name: z.string().trim().min(2, 'Имя слишком короткое').max(200),
  phone: z.string().trim().min(10, 'Некорректный номер телефона').max(40),
  comment: z.string().max(2000).optional(),
  purpose: z.enum(['consultation', 'presentation']).default('consultation'),
  consent: z.boolean().refine((v) => v === true, {
    message: 'Необходимо согласие на обработку персональных данных',
  }),
  clientId: z.string().max(4096).optional(),
});

const statusSchema = z.object({
  status: z.enum(['new', 'in_progress', 'done', 'cancelled']),
});

const MANAGER_CHAT_ID = process.env.MANAGER_CHAT_ID || '';
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const BOT_WEBHOOK_ENABLED = Boolean(getBotWebhookUrl('lead'));

async function notifyBotOfLead(leadId: string, text: string): Promise<void> {
  if (!BOT_WEBHOOK_ENABLED) {
    // Фоллбэк: прямая отправка в Telegram (работает только если бэкенд может достучаться до api.telegram.org).
    if (MANAGER_CHAT_ID && BOT_TOKEN) {
      await sendTelegramMessage(BOT_TOKEN, MANAGER_CHAT_ID, text);
    }
    return;
  }
  try {
    const status = await sendBotWebhook('lead', { leadId, text }, 5000);
    logger.info('Bot webhook notified', { leadId, status });
  } catch (err: any) {
    logger.warn('Bot webhook notify failed', { leadId, status: err?.response?.status, message: err?.message });
  }
}

async function notifyBotOfStatus(leadId: string, clientTelegramId: string | null | undefined, status: string, objectTitle: string): Promise<void> {
  if (!clientTelegramId) return;
  if (!BOT_WEBHOOK_ENABLED) return;
  const statusLabels: Record<string, string> = {
    new: 'новая',
    in_progress: 'в работе',
    done: 'выполнена',
    cancelled: 'отменена',
  };
  const text = `
<b>Статус вашей заявки изменён</b>

<b>Объект:</b> ${escapeHtml(objectTitle)}
<b>Новый статус:</b> ${statusLabels[status] || status}
    `.trim();
  try {
    const statusCode = await sendBotWebhook(
      'status',
      { leadId, clientTelegramId, status, text },
      5000
    );
    logger.info('Bot status notify sent', { leadId, status: statusCode });
  } catch (err: any) {
    logger.warn('Bot status notify failed', { leadId, status: err?.response?.status, message: err?.message });
  }
}

async function mergeGuestLeads(clientToken: unknown, userId: string): Promise<void> {
  const guestClientId = verifyGuestToken(clientToken);
  if (!guestClientId) return;
  await prisma.lead.updateMany({
    where: { clientId: guestClientId, userId: null },
    data: { userId, clientId: null },
  });
}

function pagination(req: Request) {
  const pageRaw = Number.parseInt(String(req.query.page || '1'), 10);
  const limitRaw = Number.parseInt(String(req.query.limit || PAGE_LIMIT), 10);
  return {
    page: Number.isSafeInteger(pageRaw) && pageRaw > 0 ? Math.min(pageRaw, 1_000_000) : 1,
    limit: Number.isSafeInteger(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, PAGE_LIMIT) : PAGE_LIMIT,
  };
}

const LEAD_SORTS = new Set([
  'createdAt_desc',
  'createdAt_asc',
  'name_asc',
  'name_desc',
  'status_asc',
  'object_asc',
]);

const LEAD_STATUS_VALUES = ['new', 'in_progress', 'done', 'cancelled'] as const;

function leadFiltersSql(q: string, status: string): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  if (q) {
    const like = `%${q}%`;
    parts.push(Prisma.sql`(l.name ILIKE ${like} OR l.phone ILIKE ${like} OR o.title ILIKE ${like})`);
  }
  if (status) {
    parts.push(Prisma.sql`l.status = ${status}`);
  }
  return parts.length ? Prisma.sql`AND ${Prisma.join(parts, ' AND ')}` : Prisma.empty;
}

/**
 * Status order is a business order (new -> in progress -> done -> cancelled),
 * not alphabetical, so it cannot be expressed with Prisma orderBy.
 */
async function statusSortedAdminLeads(q: string, status: string, page: number, limit: number) {
  const search = leadFiltersSql(q, status);
  const offset = (page - 1) * limit;
  const [rows, countRows] = await Promise.all([
    prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT l.id
      FROM "Lead" l
      LEFT JOIN "Object" o ON o.id = l."objectId"
      WHERE 1=1 ${search}
      ORDER BY CASE l.status
        WHEN 'new' THEN 0
        WHEN 'in_progress' THEN 1
        WHEN 'done' THEN 2
        WHEN 'cancelled' THEN 3
        ELSE 4
      END ASC, l."createdAt" DESC, l.id ASC
      LIMIT ${limit} OFFSET ${offset}
    `),
    prisma.$queryRaw<Array<{ count: number }>>(Prisma.sql`
      SELECT COUNT(*)::int AS count
      FROM "Lead" l
      LEFT JOIN "Object" o ON o.id = l."objectId"
      WHERE 1=1 ${search}
    `),
  ]);
  return {
    ids: rows.map((row) => row.id),
    total: Number(countRows[0]?.count ?? 0),
  };
}

router.get('/', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { page, limit } = pagination(req);
    const q = String(req.query.q || '').trim().slice(0, 200);
    const requestedStatus = String(req.query.status || '');
    const status = (LEAD_STATUS_VALUES as readonly string[]).includes(requestedStatus)
      ? requestedStatus
      : '';
    const requestedSort = String(req.query.sort || 'createdAt_desc');
    const sort = LEAD_SORTS.has(requestedSort) ? requestedSort : 'createdAt_desc';
    const include = {
      object: { select: { id: true, title: true, location: true, price: true } },
    };

    if (sort === 'status_asc') {
      const { ids, total } = await statusSortedAdminLeads(q, status, page, limit);
      const leads = ids.length
        ? await prisma.lead.findMany({ where: { id: { in: ids } }, include })
        : [];
      const byId = new Map(leads.map((lead) => [lead.id, lead]));
      const ordered = ids
        .map((id) => byId.get(id))
        .filter((lead) => lead !== undefined);
      res.setHeader('X-Total-Count', String(total));
      logger.info('Fetched admin leads page', { count: ordered.length, page, sort, search: Boolean(q), status });
      return res.json(ordered);
    }

    const where: any = {};
    if (status) where.status = status;
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
        { object: { is: { title: { contains: q, mode: 'insensitive' } } } },
      ];
    }
    const orderBy: any = (() => {
      switch (sort) {
        case 'createdAt_asc': return [{ createdAt: 'asc' }];
        case 'name_asc': return [{ name: 'asc' }, { createdAt: 'desc' }];
        case 'name_desc': return [{ name: 'desc' }, { createdAt: 'desc' }];
        case 'object_asc': return [{ object: { title: 'asc' } }, { createdAt: 'desc' }];
        case 'createdAt_desc':
        default: return [{ createdAt: 'desc' }];
      }
    })();

    const [leads, total] = await Promise.all([
      prisma.lead.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include,
        orderBy,
      }),
      prisma.lead.count({ where }),
    ]);
    res.setHeader('X-Total-Count', String(total));
    logger.info('Fetched admin leads page', { count: leads.length, page, sort, search: Boolean(q), status });
    res.json(leads);
  } catch (error) {
    logger.error('Error fetching leads:', error);
    res.status(500).json({ error: 'Failed to fetch leads' });
  }
});

router.get('/me', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });
    await mergeGuestLeads(req.headers['x-client-id'], userId);
    const { page, limit } = pagination(req);
    const leads = await prisma.lead.findMany({
      where: { userId },
      skip: (page - 1) * limit,
      take: limit,
      include: { object: { select: { id: true, title: true, location: true, price: true } } },
      orderBy: { createdAt: 'desc' },
    });
    logger.info('Fetched authenticated user leads', { userId, count: leads.length, page });
    res.json(leads);
  } catch (error) {
    logger.error('Error fetching user leads:', error);
    res.status(500).json({ error: 'Failed to fetch leads' });
  }
});

router.post('/', optionalAuth, async (req: Request, res: Response) => {
  try {
    const parsed = leadSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });

    const { objectId, name, phone, comment, purpose, clientId: guestToken } = parsed.data;
    const userId = req.userId || undefined;
    if (userId) await mergeGuestLeads(guestToken, userId);

    const obj = await prisma.object.findFirst({
      where: { id: objectId, moderation: { is: { status: 'approved' } } },
      select: { id: true, title: true, location: true, price: true, priceLabel: true },
    });
    if (!obj) return res.status(404).json({ error: 'Object not found' });

    let actualGuestClientId: string | undefined;
    let nextGuestToken: string | undefined;
    if (!userId) {
      actualGuestClientId = verifyGuestToken(guestToken) || crypto.randomUUID();
      nextGuestToken = signGuestToken(actualGuestClientId);
    }

    const lead = await prisma.lead.create({
      data: {
        objectId,
        userId,
        clientId: actualGuestClientId,
        name,
        phone,
        comment,
        purpose,
        consents: {
          create: {
            consentType: 'pd_processing',
            version: '1.0',
            ipAddress: req.ip || req.socket.remoteAddress || undefined,
            userAgent: req.get('User-Agent') || undefined,
            userId,
          },
        },
      },
      select: {
        id: true, objectId: true, userId: true, clientId: true,
        name: true, phone: true, comment: true, purpose: true, status: true, createdAt: true,
      },
    });

    logger.info('Lead created', { leadId: lead.id, objectId, userId });

    const priceDisplay = obj.priceLabel ? obj.priceLabel : (obj.price !== null && obj.price !== undefined ? `${obj.price.toLocaleString('ru-RU')} ₽` : 'Цена по запросу');
    const purposeLabel = purpose === 'presentation' ? 'Запрос презентации' : 'Консультация / заявка';

    const message = `
<b>${purpose === 'presentation' ? 'Запрос презентации!' : 'Новая заявка!'}</b>

<b>Тип:</b> ${escapeHtml(purposeLabel)}
<b>Объект:</b> ${escapeHtml(obj.title)}
<b>Локация:</b> ${escapeHtml(obj.location)}
<b>Цена:</b> ${priceDisplay}

<b>Клиент:</b> ${escapeHtml(name)}
<b>Телефон:</b> ${escapeHtml(phone)}
${comment ? `<b>Комментарий:</b> ${escapeHtml(comment)}` : ''}

<a href="https://t.me/gabinvest_bot/app?startapp=object_${obj.id}">Ссылка на объект</a>
    `.trim();

    // Уведомление админам через вебхук бота (бот живёт на NL, где есть доступ к Telegram API;
    // бэкенд на RF не может обращаться в api.telegram.org напрямую).
    await notifyBotOfLead(lead.id, message);

    res.status(201).json({ success: true, lead, ...(nextGuestToken ? { guestToken: nextGuestToken } : {}) });
  } catch (error) {
    logger.error('Error creating lead:', error);
    res.status(500).json({ error: 'Failed to create lead' });
  }
});

// Backward-compatible guest page. A raw localStorage ID is never accepted as proof of ownership.
router.get('/my', optionalAuth, async (req: Request, res: Response) => {
  try {
    const { page, limit } = pagination(req);
    if (req.userId) {
      await mergeGuestLeads(req.headers['x-client-id'] || req.query.clientId, req.userId);
      const leads = await prisma.lead.findMany({
        where: { userId: req.userId },
        skip: (page - 1) * limit,
        take: limit,
        include: { object: { select: { id: true, title: true, location: true, price: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return res.json(leads);
    }

    const clientId = verifyGuestToken(req.headers['x-client-id'] || req.query.clientId);
    if (!clientId) return res.json([]);
    const leads = await prisma.lead.findMany({
      where: { clientId, userId: null },
      skip: (page - 1) * limit,
      take: limit,
      include: { object: { select: { id: true, title: true, location: true, price: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(leads);
  } catch (error) {
    logger.error('Error fetching guest leads:', error);
    res.status(500).json({ error: 'Failed to fetch leads' });
  }
});

router.patch('/:id/status', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const parsed = statusSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
    const lead = await prisma.lead.update({
      where: { id },
      data: { status: parsed.data.status },
      include: {
        object: { select: { title: true } },
        user: { select: { telegramId: true } },
      },
    });
    logger.info('Lead status updated', { leadId: id, status: parsed.data.status });
    await notifyBotOfStatus(lead.id, lead.user?.telegramId, parsed.data.status, lead.object.title);
    res.json(lead);
  } catch (error) {
    logger.error('Error updating lead status:', error);
    res.status(500).json({ error: 'Failed to update lead status' });
  }
});

router.delete('/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    await prisma.lead.delete({ where: { id } });
    logger.info('Lead deleted', { leadId: id });
    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting lead:', error);
    res.status(500).json({ error: 'Failed to delete lead' });
  }
});

router.delete('/my/:id', optionalAuth, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    if (req.userId) {
      const result = await prisma.lead.deleteMany({ where: { id, userId: req.userId } });
      if (result.count === 0) return res.status(404).json({ error: 'Lead not found' });
      return res.status(204).send();
    }

    const clientId = verifyGuestToken(req.headers['x-client-id'] || req.query.clientId);
    if (!clientId) return res.status(401).json({ error: 'Unauthorized' });
    const result = await prisma.lead.deleteMany({ where: { id, clientId, userId: null } });
    if (result.count === 0) return res.status(404).json({ error: 'Lead not found' });
    return res.status(204).send();
  } catch (error) {
    logger.error('Error deleting lead by owner:', error);
    res.status(500).json({ error: 'Failed to delete lead' });
  }
});

export default router;
