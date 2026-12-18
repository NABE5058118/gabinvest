import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { prisma } from '../lib/prisma.js';
import crypto from 'crypto';
import { fileTypeFromFile } from 'file-type';
import { z } from 'zod';
import { createLogger } from '../utils/logger.js';
import { processImage } from '../utils/imageProcessor.js';
import { normalizeOfferFileName } from '../utils/filename.js';
import { matchesBotSyncSecret } from '../lib/botSync.js';
import { sendBotWebhook } from '../lib/botWebhook.js';
import { invalidateCache } from '../utils/cache.js';
import { adminAuthMiddleware } from '../middleware/jwt.js';
const requireAdmin = adminAuthMiddleware;

const router = Router();
const logger = createLogger('admin');

/**
 * Notify bot subscribers about a newly published object.
 *
 * The payload is built from the database (not from request body) so the bot always
 * receives the same fields that the catalog shows. Notifications are sent only for
 * objects whose moderation status is `approved`.
 */
async function notifyBotOfApprovedObject(objectId: string): Promise<void> {
  try {
    const obj = await prisma.object.findUnique({
      where: { id: objectId },
      include: {
        moderation: { select: { status: true } },
        images: { orderBy: { sort: 'asc' }, take: 1 },
      },
    });

    if (!obj) {
      logger.warn('Bot object notify skipped: object not found', { objectId });
      return;
    }

    const moderationStatus = obj.moderation?.status ?? null;
    if (moderationStatus !== 'approved') {
      logger.info('Bot object notify skipped: object is not approved', { objectId, moderationStatus });
      return;
    }

    const image = obj.image || obj.images[0]?.url || null;
    const status = await sendBotWebhook(
      'object',
      {
        objectId: obj.id,
        status: moderationStatus,
        moderationStatus,
        title: obj.title,
        dealType: obj.dealType,
        type: obj.type,
        location: obj.location,
        city: obj.city,
        price: obj.price,
        priceLabel: obj.priceLabel,
        pricePerSqm: obj.pricePerSqm,
        pricePerSqmMin: obj.pricePerSqmMin,
        priceIndicator: obj.priceIndicator,
        area: obj.area,
        landArea: obj.landArea,
        description: obj.description,
        image,
      },
      15000
    );
    if (status === null) return;
    logger.info('Bot object notify sent', { objectId, status });
  } catch (err: any) {
    logger.warn('Bot object notify failed', { objectId, status: err?.response?.status, message: err?.message });
    // Don't throw - notification failure should not block moderation.
  }
}

type PriceSnapshot = {
  dealType: string;
  price: number | null;
  priceLabel: string | null;
  pricePerSqm: number | null;
  pricePerSqmMin: number | null;
};

function normalizePriceLabel(label?: string | null): string | null {
  const trimmed = label?.trim();
  return trimmed ? trimmed : null;
}

function priceSnapshotFromObject(obj: {
  dealType: string;
  price: number | null;
  priceLabel: string | null;
  pricePerSqm: number | null;
  pricePerSqmMin: number | null;
}): PriceSnapshot {
  return {
    dealType: obj.dealType,
    price: obj.price ?? null,
    priceLabel: normalizePriceLabel(obj.priceLabel),
    pricePerSqm: obj.pricePerSqm ?? null,
    pricePerSqmMin: obj.pricePerSqmMin ?? null,
  };
}

function hasPriceChanged(previous: PriceSnapshot, next: PriceSnapshot): boolean {
  return (
    previous.dealType !== next.dealType ||
    previous.price !== next.price ||
    previous.priceLabel !== next.priceLabel ||
    previous.pricePerSqm !== next.pricePerSqm ||
    previous.pricePerSqmMin !== next.pricePerSqmMin
  );
}

/**
 * Notify bot subscribers when the price of an already approved object changes.
 *
 * The previous price snapshot is stored in the old* fields of the object (for
 * the marketplace-style crossed-out price in the catalog) and is also sent in
 * the webhook payload so the bot can show "was -> became".
 */
async function notifyBotOfPriceChange(objectId: string, oldPrice: PriceSnapshot): Promise<void> {
  try {
    const obj = await prisma.object.findUnique({
      where: { id: objectId },
      include: {
        moderation: { select: { status: true } },
        images: { orderBy: { sort: 'asc' }, take: 1 },
      },
    });

    if (!obj) {
      logger.warn('Bot price notify skipped: object not found', { objectId });
      return;
    }

    const moderationStatus = obj.moderation?.status ?? null;
    if (moderationStatus !== 'approved') {
      logger.info('Bot price notify skipped: object is not approved', { objectId, moderationStatus });
      return;
    }

    const image = obj.image || obj.images[0]?.url || null;
    const status = await sendBotWebhook(
      'price',
      {
        event: 'price_changed',
        objectId: obj.id,
        status: moderationStatus,
        moderationStatus,
        title: obj.title,
        dealType: obj.dealType,
        oldDealType: oldPrice.dealType,
        type: obj.type,
        location: obj.location,
        city: obj.city,
        oldPrice: oldPrice.price,
        oldPriceLabel: oldPrice.priceLabel,
        oldPricePerSqm: oldPrice.pricePerSqm,
        oldPricePerSqmMin: oldPrice.pricePerSqmMin,
        price: obj.price,
        priceLabel: obj.priceLabel,
        pricePerSqm: obj.pricePerSqm,
        pricePerSqmMin: obj.pricePerSqmMin,
        priceIndicator: obj.priceIndicator,
        area: obj.area,
        landArea: obj.landArea,
        description: obj.description,
        image,
      },
      15000,
    );
    if (status === null) return;
    logger.info('Bot price notify sent', { objectId, status });
  } catch (err: any) {
    logger.warn('Bot price notify failed', { objectId, status: err?.response?.status, message: err?.message });
    // Don't throw - notification failure should not block price update.
  }
}

/**
 * After an image is uploaded, ensure `object.image` points at the first image.
 *
 * Notification is intentionally NOT sent here: moderators may upload or re-upload
 * images while the object is still pending. Publishing is handled by the moderation
 * endpoint, which sends a single notification once the status becomes `approved`.
 */
async function syncObjectMainImage(objectId: string): Promise<void> {
  try {
    const obj = await prisma.object.findUnique({
      where: { id: objectId },
      select: { id: true, image: true },
    });
    if (!obj || obj.image) return;

    const firstImage = await prisma.objectImage.findFirst({
      where: { objectId },
      orderBy: { sort: 'asc' },
    });
    if (!firstImage) return;

    await prisma.object.update({
      where: { id: objectId },
      data: { image: firstImage.url },
    });
  } catch (err: any) {
    logger.warn('Object main image sync failed', { objectId, err: err?.message });
  }
}

declare global { namespace Express { interface Request { adminActor?: string } } }

const objectTypeEnum = ['ГАБ', 'Торговый центр', 'Земельный участок', 'Офис', 'Склад', 'Гостиница', 'Помещение свободного назначения', 'Готовый бизнес', 'Производство'] as const;
type ObjectType = typeof objectTypeEnum[number];

const priceIndicatorEnum = ['below_market', 'market', 'above_market'] as const;
type PriceIndicator = typeof priceIndicatorEnum[number];

const dealTypeEnum = ['sale', 'rent'] as const;
type DealType = typeof dealTypeEnum[number];

const placementTypeEnum = ['standard', 'paid', 'exclusive'] as const;
type PlacementType = typeof placementTypeEnum[number];

const moderationStatusEnum = ['pending', 'approved', 'rejected'] as const;
type ModerationStatus = typeof moderationStatusEnum[number];

const caseStatusEnum = ['pending', 'approved', 'rejected'] as const;
type CaseStatus = typeof caseStatusEnum[number];

const caseBaseSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(5000).nullable().optional(),
  location: z.string().max(300).nullable().optional(),
  price: z.coerce.number().int().positive().max(2_147_483_647).nullable().optional(),
  imageBefore: z.string().nullable().optional(),
  imageAfter: z.string().nullable().optional(),
  status: z.enum(caseStatusEnum).nullable().optional(),
});

const createCaseSchema = caseBaseSchema.refine((data) => !!data.title, { path: ['title'], message: 'Укажите название' });

const updateCaseSchema = caseBaseSchema.partial();

const objectBaseSchema = z.object({
  title: z.string().min(1).max(200),
  dealType: z.enum(dealTypeEnum).default('sale'),
  type: z.enum(objectTypeEnum),
  price: z.coerce.number().int().positive().max(2_147_483_647, 'Цена слишком большая').nullable().optional(),
  priceLabel: z.string().max(50).nullable().optional(),
  pricePerSqm: z.coerce.number().int().positive().max(1_000_000, 'Цена за кв.м слишком большая').nullable().optional(),
  pricePerSqmMin: z.coerce.number().int().positive().max(1_000_000, 'Мин. цена за кв.м слишком большая').nullable().optional(),
  location: z.string().min(1).max(300),
  city: z.string().max(100).nullable().optional(),
  area: z.coerce.number().finite().positive().max(1_000_000, 'Площадь слишком большая').nullable().optional(),
  landArea: z.coerce.number().finite().positive().max(1_000_000, 'Площадь ЗУ слишком большая').nullable().optional(),
  cadastreNumber: z.string().max(100).nullable().optional(),
  paybackYears: z.coerce.number().positive().max(100).nullable().optional(),
  monthlyRent: z.coerce.number().int().positive().nullable().optional(),
  annualRevenue: z.coerce.number().int().positive().nullable().optional(),
  leaseEndYear: z.coerce.number().int().min(1900).max(2100).nullable().optional(),
  priceIndicator: z.enum(priceIndicatorEnum).nullable().optional(),
  isHot: z.boolean().optional(),
  description: z.string().max(5000).nullable().optional(),
  image: z.string().nullable().optional(),
});

const createObjectSchema = objectBaseSchema;

const updateObjectSchema = objectBaseSchema.partial();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.join(__dirname, '..', '..', 'uploads');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const IMAGE_MIME_ALIASES: Record<string, string> = {
  'image/jpg': 'image/jpeg',
};

function normalizeMime(mime: string): string {
  return IMAGE_MIME_ALIASES[mime] || mime;
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/jpg',
]);

async function verifyFileType(filePath: string, expectedMime: string): Promise<boolean> {
  try {
    const type = await fileTypeFromFile(filePath);
    if (!type) return false;
    return normalizeMime(type.mime) === normalizeMime(expectedMime);
  } catch {
    // Failure to inspect file bytes is a hard rejection, never a successful type check.
    return false;
  }
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = ['.pdf', '.pptx', '.jpg', '.jpeg', '.png', '.webp'];
    if (!allowedExts.includes(ext)) {
      return cb(new Error('Invalid file extension'), '');
    }
    const unique = crypto.randomUUID();
    cb(null, unique + ext);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/jpg',
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type'));
    }
  },
});

const imageStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const unique = crypto.randomUUID();
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, unique + ext);
  },
});

const imageUpload = multer({
  storage: imageStorage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type'));
    }
  },
});

const bulkImageUpload = multer({
  storage: imageStorage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type'));
    }
  },
});

router.get('/objects', requireAdmin, async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, Math.min(1_000_000, Number.parseInt(String(req.query.page || '1'), 10) || 1));
    const limit = Math.max(1, Math.min(50, Number.parseInt(String(req.query.limit || '50'), 10) || 50));
    const statusParam = String(req.query.status || '');
    const q = String(req.query.q || '').trim().slice(0, 200);
    const sort = String(req.query.sort || 'createdAt_desc');
    const where: any = {};
    if (statusParam && moderationStatusEnum.includes(statusParam as ModerationStatus)) {
      where.moderation = { is: { status: statusParam as ModerationStatus } };
    }
    if (q) {
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { location: { contains: q, mode: 'insensitive' } },
        { city: { contains: q, mode: 'insensitive' } },
      ];
    }
    const orderBy: any = (() => {
      switch (sort) {
        case 'createdAt_asc': return { createdAt: 'asc' };
        case 'title_asc': return { title: 'asc' };
        case 'price_asc': return { price: 'asc' };
        case 'price_desc': return { price: 'desc' };
        case 'createdAt_desc':
        default: return { createdAt: 'desc' };
      }
    })();

    const [objects, total] = await Promise.all([
      prisma.object.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy,
        include: {
          images: { select: { id: true, url: true, sort: true } },
          moderation: { select: { id: true, status: true } },
        },
      }),
      prisma.object.count({ where }),
    ]);

    res.setHeader('X-Total-Count', String(total));
    res.json(objects);
  } catch (error) {
    logger.error('Error fetching admin objects:', error);
    res.status(500).json({ error: 'Failed to fetch objects' });
  }
});

router.get('/objects/:id', requireAdminOrBot, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const obj = await prisma.object.findUnique({
      where: { id },
      include: {
        images: true,
        tenants: true,
        expenses: true,
        legalConstraints: true,
        engineeringSpec: true,
        vatRate: true,
        moderation: true,
        placement: true,
        leases: { include: { tenant: true } },
      },
    });
    if (!obj) {
      return res.status(404).json({ error: 'Object not found' });
    }
    res.json(obj);
  } catch (error) {
    logger.error('Error fetching object:', error);
    res.status(500).json({ error: 'Failed to fetch object' });
  }
});

router.post('/objects', requireAdmin, async (req: Request, res: Response) => {
  try {
    const parsed = createObjectSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }

    const data = parsed.data;
    const price = Math.min(Number(data.price), 2_147_483_647);
    const area = Math.min(Number(data.area), 1_000_000);

    const obj = await prisma.object.create({
      data: {
        title: data.title,
        dealType: data.dealType || 'sale',
        type: data.type,
        price: data.price ?? null,
        priceLabel: data.priceLabel || null,
        pricePerSqm: data.pricePerSqm ?? null,
        pricePerSqmMin: data.pricePerSqmMin ?? null,
        location: data.location,
        city: data.city || null,
        area: data.area ?? null,
        landArea: data.landArea ?? null,
        cadastreNumber: data.cadastreNumber || null,
        paybackYears: data.paybackYears ?? null,
        monthlyRent: data.monthlyRent ?? null,
        annualRevenue: data.annualRevenue ?? null,
        leaseEndYear: data.leaseEndYear ?? null,
        priceIndicator: data.priceIndicator || null,
        isHot: data.isHot ?? false,
        description: data.description || null,
        image: data.image || null,
        moderation: { create: { status: 'pending' } },
        placement: { create: { type: 'standard' } },
      },
    });
    invalidateCache('catalog:');
    res.status(201).json(obj);
  } catch (error) {
    logger.error('Error creating object:', error);
    res.status(500).json({ error: 'Failed to create object' });
  }
});

router.put('/objects/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const parsed = updateObjectSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }

    const existing = await prisma.object.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Object not found' });
    }

    const data = parsed.data;
    const updateData: Record<string, unknown> = {};
    if (data.title !== undefined) updateData.title = data.title;
    if (data.dealType !== undefined) updateData.dealType = data.dealType;
    if (data.type !== undefined) updateData.type = data.type;
    if (data.price !== undefined) updateData.price = data.price;
    if (data.priceLabel !== undefined) updateData.priceLabel = data.priceLabel;
    if (data.pricePerSqm !== undefined) updateData.pricePerSqm = data.pricePerSqm;
    if (data.pricePerSqmMin !== undefined) updateData.pricePerSqmMin = data.pricePerSqmMin;
    if (data.location !== undefined) updateData.location = data.location;
    if (data.city !== undefined) updateData.city = data.city;
    if (data.area !== undefined) updateData.area = data.area;
    if (data.landArea !== undefined) updateData.landArea = data.landArea;
    if (data.cadastreNumber !== undefined) updateData.cadastreNumber = data.cadastreNumber;
    if (data.paybackYears !== undefined) updateData.paybackYears = data.paybackYears;
    if (data.monthlyRent !== undefined) updateData.monthlyRent = data.monthlyRent;
    if (data.annualRevenue !== undefined) updateData.annualRevenue = data.annualRevenue;
    if (data.leaseEndYear !== undefined) updateData.leaseEndYear = data.leaseEndYear;
    if (data.priceIndicator !== undefined) updateData.priceIndicator = data.priceIndicator;
    if (data.isHot !== undefined) updateData.isHot = data.isHot;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.image !== undefined) updateData.image = data.image;

    const oldPriceSnapshot = priceSnapshotFromObject(existing);
    const newPriceSnapshot: PriceSnapshot = {
      dealType: data.dealType ?? existing.dealType,
      price: data.price !== undefined ? data.price ?? null : oldPriceSnapshot.price,
      priceLabel: data.priceLabel !== undefined
        ? normalizePriceLabel(data.priceLabel)
        : oldPriceSnapshot.priceLabel,
      pricePerSqm: data.pricePerSqm !== undefined ? data.pricePerSqm ?? null : oldPriceSnapshot.pricePerSqm,
      pricePerSqmMin: data.pricePerSqmMin !== undefined
        ? data.pricePerSqmMin ?? null
        : oldPriceSnapshot.pricePerSqmMin,
    };
    const priceChanged = hasPriceChanged(oldPriceSnapshot, newPriceSnapshot);

    // Keep the previous price only when the price actually changes; editing
    // other fields must not erase the marketplace "old price" badge.
    if (priceChanged) {
      updateData.oldPrice = oldPriceSnapshot.price;
      updateData.oldPriceLabel = oldPriceSnapshot.priceLabel;
      updateData.oldPricePerSqm = oldPriceSnapshot.pricePerSqm;
      updateData.oldPricePerSqmMin = oldPriceSnapshot.pricePerSqmMin;
    }

    const obj = await prisma.object.update({
      where: { id },
      data: updateData,
    });
    invalidateCache('catalog:');
    if (priceChanged) {
      void notifyBotOfPriceChange(id, oldPriceSnapshot);
    }
    res.json(obj);
  } catch (error) {
    logger.error('Error updating object:', error);
    res.status(500).json({ error: 'Failed to update object' });
  }
});

router.delete('/objects/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const obj = await prisma.object.findUnique({
      where: { id },
      select: { offerFileUrl: true, image: true },
    });

    await prisma.object.delete({ where: { id } });
    invalidateCache('catalog:');

    if (obj) {
      [obj.offerFileUrl, obj.image].forEach((filePath) => {
        if (!filePath) return;
        try {
          const filename = path.basename(filePath);
          const fullPath = path.join(uploadsDir, filename);
          if (fs.existsSync(fullPath)) {
            fs.unlinkSync(fullPath);
          }
        } catch (fileError: any) {
          if (fileError?.code !== 'EACCES') {
            throw fileError;
          }
        }
      });
    }

    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting object:', error);
    res.status(500).json({ error: 'Failed to delete object' });
  }
});

router.post(
  '/objects/:id/offer',
  requireAdmin,
  upload.single('offer'),
  async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const file = req.file;

      if (!file) {
        return res.status(400).json({ error: 'File is required' });
      }

      const expectedMime = file.mimetype === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        : file.mimetype;
      const isValid = await verifyFileType(file.path, expectedMime);
      if (!isValid) {
        try {
          fs.unlinkSync(file.path);
        } catch (fileError: any) {
          if (fileError?.code !== 'EACCES') {
            throw fileError;
          }
        }
        return res.status(400).json({ error: 'Invalid file content' });
      }

      const fileUrl = `/uploads/${file.filename}`;

      const obj = await prisma.object.findUnique({ where: { id } });
      if (!obj) {
        return res.status(404).json({ error: 'Object not found' });
      }

      const updated = await prisma.object.update({
        where: { id },
        data: {
          offerFileUrl: fileUrl,
          offerFileName: normalizeOfferFileName(file.originalname),
          offerFileType: file.mimetype,
        },
      });

      res.json(updated);
    } catch (error) {
      logger.error('Error uploading offer:', error);
      res.status(500).json({ error: 'Failed to upload offer' });
    }
  }
);

router.get('/objects/:id/offer', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const obj = await prisma.object.findUnique({
      where: { id },
      select: {
        id: true,
        offerFileUrl: true,
        offerFileName: true,
        offerFileType: true,
      },
    });

    if (!obj || !obj.offerFileUrl) {
      return res.status(404).json({ error: 'Offer not found' });
    }

    res.json({
      fileUrl: obj.offerFileUrl,
      fileName: obj.offerFileName,
      fileType: obj.offerFileType,
    });
  } catch (error) {
    logger.error('Error fetching offer:', error);
    res.status(500).json({ error: 'Failed to fetch offer' });
  }
});

router.get('/objects/:id/offer/download', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const obj = await prisma.object.findUnique({
      where: { id },
      select: {
        id: true,
        offerFileUrl: true,
        offerFileName: true,
        offerFileType: true,
      },
    });

    if (!obj || !obj.offerFileUrl) {
      return res.status(404).json({ error: 'Offer not found' });
    }

    const basename = path.basename(obj.offerFileUrl);
    if (!/^[a-zA-Z0-9_\-\.]+$/.test(basename)) {
      return res.status(400).json({ error: 'Invalid filename' });
    }
    const filePath = path.join(uploadsDir, basename);

    const rawName = obj.offerFileName || 'offer.pdf';

    const normalizedName = normalizeOfferFileName(rawName);

    const encodedName = encodeURIComponent(normalizedName)
      .replace(/[!'()*~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

    res.setHeader(
      'Content-Disposition',
      `attachment; filename="fallback.pdf"; filename*=UTF-8''${encodedName}`
    );

    if (obj.offerFileType) {
      res.setHeader('Content-Type', obj.offerFileType);
    }

    res.sendFile(filePath);
  } catch (error) {
    logger.error('Error downloading offer:', error);
    res.status(500).json({ error: 'Failed to download offer' });
  }
});

router.post('/objects/:id/image', requireAdmin, imageUpload.single('image'), async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const file = req.file;

      if (!file) {
        return res.status(400).json({ error: 'File is required' });
      }

      const isValid = await verifyFileType(file.path, file.mimetype);
      if (!isValid) {
        try {
          fs.unlinkSync(file.path);
        } catch (fileError: any) {
          if (fileError?.code !== 'EACCES') {
            throw fileError;
          }
        }
        return res.status(400).json({ error: 'Invalid image content' });
      }

      const processedPath = await processImage(file.path);
      const imageUrl = `/uploads/${path.basename(processedPath)}`;

      const obj = await prisma.object.update({
        where: { id },
        data: { image: imageUrl },
      });

      res.json(obj);
    } catch (error: any) {
      logger.error('Error uploading image:', error);
      const message = error?.code === 'EACCES'
        ? 'Нет прав на запись в папку загрузок'
        : 'Failed to upload image';
      res.status(500).json({ error: message });
    }
  }
);

router.delete('/objects/:id/image', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const obj = await prisma.object.findUnique({
      where: { id },
      select: { image: true },
    });

    const filename = obj?.image ? path.basename(obj.image) : null;

    await prisma.object.update({
      where: { id },
      data: { image: null },
    });

    if (filename) {
      try {
        const fullPath = path.join(uploadsDir, filename);
        if (fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
        }
      } catch (fileError: any) {
        if (fileError?.code !== 'EACCES') {
          throw fileError;
        }
      }
    }

    res.json(obj || {});
  } catch (error) {
    logger.error('Error removing image:', error);
    res.status(500).json({ error: 'Failed to remove image' });
  }
});

router.post('/objects/:id/images', requireAdmin, imageUpload.single('image'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: 'File is required' });
    }

      const isValid = await verifyFileType(file.path, file.mimetype);
      if (!isValid) {
        try {
          fs.unlinkSync(file.path);
        } catch (fileError: any) {
          if (fileError?.code !== 'EACCES') {
            throw fileError;
          }
        }
        return res.status(400).json({ error: 'Invalid image content' });
      }

      const processedPath = await processImage(file.path);
      const imageUrl = `/uploads/${path.basename(processedPath)}`;

      const img = await prisma.objectImage.create({
        data: {
          objectId: id,
          url: imageUrl,
        },
      });

      await syncObjectMainImage(id);

      res.status(201).json(img);
  } catch (error: any) {
    logger.error('Error uploading image:', error);
    res.status(500).json({ error: 'Failed to upload image' });
  }
});

router.post('/objects/:id/images/bulk', requireAdmin, bulkImageUpload.array('images', 10), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const files = req.files as Express.Multer.File[] | undefined;

    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'Files are required' });
    }

    for (const file of files) {
      const isValid = await verifyFileType(file.path, file.mimetype);
      if (!isValid) {
        for (const f of files) {
          try {
            fs.unlinkSync(f.path);
          } catch (fileError: any) {
            if (fileError?.code !== 'EACCES') {
              throw fileError;
            }
          }
        }
        return res.status(400).json({ error: 'Invalid image content' });
      }
    }

    const processed = await Promise.all(files.map((file) => processImage(file.path)));

    const created = await prisma.$transaction(
      processed.map((processedPath) =>
        prisma.objectImage.create({
          data: {
            objectId: id,
            url: `/uploads/${path.basename(processedPath)}`,
          },
        })
      )
    );

    if (created.length > 0) {
      await syncObjectMainImage(id);
    }

    res.status(201).json(created);
  } catch (error: any) {
    logger.error('Error uploading images in bulk:', error);
    res.status(500).json({ error: 'Failed to upload images' });
  }
});

router.delete('/objects/:id/images/:imageId', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const imageId = String(req.params.imageId);

    const img = await prisma.objectImage.findUnique({
      where: { id: imageId },
    });

    if (!img || img.objectId !== id) {
      return res.status(404).json({ error: 'Image not found' });
    }

    const filename = path.basename(img.url);

    await prisma.objectImage.delete({ where: { id: imageId } });

    try {
      const fullPath = path.join(uploadsDir, filename);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    } catch (fileError: any) {
      if (fileError?.code !== 'EACCES') {
        throw fileError;
      }
    }

    res.status(204).send();
  } catch (error) {
    logger.error('Error removing image:', error);
    res.status(500).json({ error: 'Failed to remove image' });
  }
});

function allowBotSync(req: Request): boolean {
  const supplied = req.get('x-bot-sync-secret') || '';
  return matchesBotSyncSecret(supplied);
}

function requireAdminOrBot(req: Request, res: Response, next: NextFunction) {
  if (allowBotSync(req)) {
    next();
    return;
  }
  void adminAuthMiddleware(req, res, next);
}

router.get('/users/notify-subscribers', requireAdminOrBot, async (req: Request, res: Response) => {
  try {
    const objectId = typeof req.query.objectId === 'string' && req.query.objectId.trim()
      ? req.query.objectId.trim()
      : null;
    // For a specific object include users who favorited it, so price-change
    // notifications also reach people tracking that object.
    const where: Record<string, unknown> = { telegramId: { not: null } };
    if (objectId) {
      where.OR = [
        { notifyNewObjects: true },
        { favorites: { some: { objectId } } },
      ];
    } else {
      where.notifyNewObjects = true;
    }
    const users = await prisma.user.findMany({
      where,
      select: { telegramId: true },
    });
    res.json(users.map((u) => ({ telegramId: u.telegramId })));
  } catch (error) {
    logger.error('Error fetching notify subscribers:', error);
    res.status(500).json({ error: 'Failed to fetch subscribers' });
  }
});

router.get('/objects/:id/tenants', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const tenants = await prisma.tenant.findMany({
      where: { objectId: id },
      include: { leases: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json(tenants);
  } catch (error) {
    logger.error('Error fetching tenants:', error);
    res.status(500).json({ error: 'Failed to fetch tenants' });
  }
});

    router.post('/objects/:id/tenants', requireAdmin, async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const { name, category } = req.body;

      const tenant = await prisma.tenant.create({
        data: {
          objectId: id,
          name,
          category: category || null,
        },
      });

      res.status(201).json(tenant);
    } catch (error) {
      logger.error('Error creating tenant:', error);
      res.status(500).json({ error: 'Failed to create tenant' });
    }
  }
);

router.delete('/objects/:id/tenants/:tenantId', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const tenantId = String(req.params.tenantId);

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
    });

    if (!tenant || tenant.objectId !== id) {
      return res.status(404).json({ error: 'Tenant not found' });
    }

    await prisma.tenant.delete({ where: { id: tenantId } });
    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting tenant:', error);
    res.status(500).json({ error: 'Failed to delete tenant' });
  }
});

router.get('/objects/:id/leases', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const leases = await prisma.lease.findMany({
      where: { objectId: id },
      include: { tenant: true },
      orderBy: { endDate: 'asc' },
    });
    res.json(leases);
  } catch (error) {
    logger.error('Error fetching leases:', error);
    res.status(500).json({ error: 'Failed to fetch leases' });
  }
});

router.post('/objects/:id/leases', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { tenantId, startDate, endDate, monthlyRent, isFixed, percentOfTurnover, indexationPercent } = req.body;

    const lease = await prisma.lease.create({
      data: {
        objectId: id,
        tenantId,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        monthlyRent: Number(monthlyRent),
        isFixed: Boolean(isFixed),
        percentOfTurnover: percentOfTurnover ? Number(percentOfTurnover) : null,
        indexationPercent: indexationPercent ? Number(indexationPercent) : null,
      },
      include: { tenant: true },
    });

    res.status(201).json(lease);
  } catch (error) {
    logger.error('Error creating lease:', error);
    res.status(500).json({ error: 'Failed to create lease' });
  }
});

router.delete('/objects/:id/leases/:leaseId', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const leaseId = String(req.params.leaseId);

    const lease = await prisma.lease.findUnique({
      where: { id: leaseId },
    });

    if (!lease || lease.objectId !== id) {
      return res.status(404).json({ error: 'Lease not found' });
    }

    await prisma.lease.delete({ where: { id: leaseId } });
    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting lease:', error);
    res.status(500).json({ error: 'Failed to delete lease' });
  }
});

router.get('/objects/:id/expenses', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const expenses = await prisma.expense.findMany({
      where: { objectId: id },
      orderBy: { createdAt: 'desc' },
    });
    res.json(expenses);
  } catch (error) {
    logger.error('Error fetching expenses:', error);
    res.status(500).json({ error: 'Failed to fetch expenses' });
  }
});

router.post('/objects/:id/expenses', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { name, amount, compensatedByTenant, ownerOnly, note } = req.body;

    const expense = await prisma.expense.create({
      data: {
        objectId: id,
        name,
        amount: Number(amount),
        compensatedByTenant: Boolean(compensatedByTenant),
        ownerOnly: Boolean(ownerOnly),
        note: note || null,
      },
    });

    res.status(201).json(expense);
  } catch (error) {
    logger.error('Error creating expense:', error);
    res.status(500).json({ error: 'Failed to create expense' });
  }
});

router.delete('/objects/:id/expenses/:expenseId', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const expenseId = String(req.params.expenseId);

    const expense = await prisma.expense.findUnique({
      where: { id: expenseId },
    });

    if (!expense || expense.objectId !== id) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    await prisma.expense.delete({ where: { id: expenseId } });
    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting expense:', error);
    res.status(500).json({ error: 'Failed to delete expense' });
  }
});

router.get('/objects/:id/legal-constraints', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const constraints = await prisma.legalConstraint.findMany({
      where: { objectId: id },
      orderBy: { createdAt: 'desc' },
    });
    res.json(constraints);
  } catch (error) {
    logger.error('Error fetching legal constraints:', error);
    res.status(500).json({ error: 'Failed to fetch legal constraints' });
  }
});

router.post('/objects/:id/legal-constraints', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { type, description } = req.body;

    const constraint = await prisma.legalConstraint.create({
      data: {
        objectId: id,
        type,
        description,
      },
    });

    res.status(201).json(constraint);
  } catch (error) {
    logger.error('Error creating legal constraint:', error);
    res.status(500).json({ error: 'Failed to create legal constraint' });
  }
});

router.delete('/objects/:id/legal-constraints/:constraintId', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const constraintId = String(req.params.constraintId);

    const constraint = await prisma.legalConstraint.findUnique({
      where: { id: constraintId },
    });

    if (!constraint || constraint.objectId !== id) {
      return res.status(404).json({ error: 'Legal constraint not found' });
    }

    await prisma.legalConstraint.delete({ where: { id: constraintId } });
    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting legal constraint:', error);
    res.status(500).json({ error: 'Failed to delete legal constraint' });
  }
});

router.get('/objects/:id/engineering', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const spec = await prisma.engineeringSpec.findUnique({
      where: { objectId: id },
    });

    if (!spec) {
      return res.status(404).json({ error: 'Engineering spec not found' });
    }

    res.json(spec);
  } catch (error) {
    logger.error('Error fetching engineering spec:', error);
    res.status(500).json({ error: 'Failed to fetch engineering spec' });
  }
});

router.post('/objects/:id/engineering', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { electricityKw, waterParams, gasParams } = req.body;

    const spec = await prisma.engineeringSpec.upsert({
      where: { objectId: id },
      update: {
        electricityKw: electricityKw || null,
        waterParams: waterParams || null,
        gasParams: gasParams || null,
      },
      create: {
        objectId: id,
        electricityKw: electricityKw || null,
        waterParams: waterParams || null,
        gasParams: gasParams || null,
      },
    });

    res.json(spec);
  } catch (error) {
    logger.error('Error saving engineering spec:', error);
    res.status(500).json({ error: 'Failed to save engineering spec' });
  }
});

router.get('/objects/:id/vat', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const vat = await prisma.vatRate.findUnique({
      where: { objectId: id },
    });

    if (!vat) {
      return res.status(404).json({ error: 'VAT rate not found' });
    }

    res.json(vat);
  } catch (error) {
    logger.error('Error fetching VAT rate:', error);
    res.status(500).json({ error: 'Failed to fetch VAT rate' });
  }
});

router.post('/objects/:id/vat', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { rate, note } = req.body;

    const vat = await prisma.vatRate.upsert({
      where: { objectId: id },
      update: {
        rate: Number(rate),
        note: note || null,
      },
      create: {
        objectId: id,
        rate: Number(rate),
        note: note || null,
      },
    });

    res.json(vat);
  } catch (error) {
    logger.error('Error saving VAT rate:', error);
    res.status(500).json({ error: 'Failed to save VAT rate' });
  }
});

router.get('/objects/:id/moderation', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const moderation = await prisma.moderation.findUnique({
      where: { objectId: id },
    });

    if (!moderation) {
      return res.status(404).json({ error: 'Moderation not found' });
    }

    res.json(moderation);
  } catch (error) {
    logger.error('Error fetching moderation:', error);
    res.status(500).json({ error: 'Failed to fetch moderation' });
  }
});

router.patch('/objects/:id/moderation', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const parsed = z.object({ status: z.enum(moderationStatusEnum), note: z.string().max(2000).optional().nullable() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid moderation status' });
    const { status, note } = parsed.data;

    const previous = await prisma.moderation.findUnique({
      where: { objectId: id },
      select: { status: true },
    });

    const moderation = await prisma.moderation.upsert({
      where: { objectId: id },
      update: {
        status: status as ModerationStatus,
        note: note || null,
        moderatedAt: new Date(),
        moderatedBy: req.adminActor || 'admin',
      },
      create: {
        objectId: id,
        status: status as ModerationStatus,
        note: note || null,
        moderatedAt: new Date(),
        moderatedBy: req.adminActor || 'admin',
      },
    });

    invalidateCache('catalog:');

    // Publish notification exactly on the transition to approved. Re-saving an
    // already approved object must not spam subscribers.
    if (status === 'approved' && previous?.status !== 'approved') {
      void notifyBotOfApprovedObject(id);
    }

    res.json(moderation);
  } catch (error) {
    logger.error('Error updating moderation:', error);
    res.status(500).json({ error: 'Failed to update moderation' });
  }
});

router.get('/objects/:id/placement', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const placement = await prisma.placement.findUnique({
      where: { objectId: id },
    });

    if (!placement) {
      return res.status(404).json({ error: 'Placement not found' });
    }

    res.json(placement);
  } catch (error) {
    logger.error('Error fetching placement:', error);
    res.status(500).json({ error: 'Failed to fetch placement' });
  }
});

router.patch('/objects/:id/placement', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { type, price, isExclusive } = req.body;

    const placement = await prisma.placement.upsert({
      where: { objectId: id },
      update: {
        type: type as PlacementType,
        price: price ? Number(price) : null,
        isExclusive: Boolean(isExclusive),
      },
      create: {
        objectId: id,
        type: type as PlacementType,
        price: price ? Number(price) : null,
        isExclusive: Boolean(isExclusive),
      },
    });

    res.json(placement);
  } catch (error) {
    logger.error('Error updating placement:', error);
    res.status(500).json({ error: 'Failed to update placement' });
  }
});

router.get('/objects/:id/payments', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const payments = await prisma.payment.findMany({
      where: { objectId: id },
      orderBy: { createdAt: 'desc' },
    });
    res.json(payments);
  } catch (error) {
    logger.error('Error fetching payments:', error);
    res.status(500).json({ error: 'Failed to fetch payments' });
  }
});

router.post('/objects/:id/payments', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { amount, currency, method, status, paidAt } = req.body;

    const payment = await prisma.payment.create({
      data: {
        objectId: id,
        amount: Number(amount),
        currency: currency || 'RUB',
        method: method || null,
        status: status || 'pending',
        paidAt: paidAt ? new Date(paidAt) : null,
      },
    });

    res.status(201).json(payment);
  } catch (error) {
    logger.error('Error creating payment:', error);
    res.status(500).json({ error: 'Failed to create payment' });
  }
});

router.get('/moderation/queue', requireAdmin, async (req: Request, res: Response) => {
  try {
    const statusParam = String(req.query.status || 'pending');
    if (statusParam !== 'all' && !moderationStatusEnum.includes(statusParam as ModerationStatus)) {
      return res.status(400).json({ error: 'Invalid moderation status' });
    }
    const page = Math.max(1, Math.min(1_000_000, Number.parseInt(String(req.query.page || '1'), 10) || 1));
    const limit = Math.max(1, Math.min(50, Number.parseInt(String(req.query.limit || '50'), 10) || 50));
    const q = String(req.query.q || '').trim().slice(0, 200);
    const sort = String(req.query.sort || 'createdAt_desc');
    const where: any = {};
    if (statusParam !== 'all') where.status = statusParam as ModerationStatus;
    if (q) {
      where.object = {
        is: {
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { location: { contains: q, mode: 'insensitive' } },
          ],
        },
      };
    }
    const orderBy: any = sort === 'createdAt_asc' ? { createdAt: 'asc' } : { createdAt: 'desc' };
    const [moderations, total] = await Promise.all([
      prisma.moderation.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          object: {
            select: { id: true, title: true, type: true, price: true, location: true },
          },
        },
        orderBy,
      }),
      prisma.moderation.count({ where }),
    ]);
    res.setHeader('X-Total-Count', String(total));
    res.json(moderations);
  } catch (error) {
    logger.error('Error fetching moderation queue:', error);
    res.status(500).json({ error: 'Failed to fetch moderation queue' });
  }
});

/* ==================== CASES (admin CRUD) ==================== */

router.get('/cases', requireAdmin, async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, Math.min(1_000_000, Number.parseInt(String(req.query.page || '1'), 10) || 1));
    const limit = Math.max(1, Math.min(50, Number.parseInt(String(req.query.limit || '50'), 10) || 50));
    const statusParam = String(req.query.status || '');
    const q = String(req.query.q || '').trim().slice(0, 200);
    const sort = String(req.query.sort || 'createdAt_desc');
    const where: any = {};
    if (statusParam && caseStatusEnum.includes(statusParam as CaseStatus)) {
      where.status = statusParam as CaseStatus;
    }
    if (q) {
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { location: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ];
    }
    const orderBy: any = (() => {
      switch (sort) {
        case 'createdAt_asc': return { createdAt: 'asc' };
        case 'title_asc': return { title: 'asc' };
        case 'price_asc': return { price: 'asc' };
        case 'price_desc': return { price: 'desc' };
        case 'createdAt_desc':
        default: return { createdAt: 'desc' };
      }
    })();
    const [cases, total] = await Promise.all([
      prisma.case.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy,
        include: {
          images: { select: { id: true, url: true, sort: true }, orderBy: { sort: 'asc' } },
        },
      }),
      prisma.case.count({ where }),
    ]);
    res.json({ cases, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    logger.error('Error fetching admin cases:', error);
    res.status(500).json({ error: 'Failed to fetch cases' });
  }
});

router.get('/cases/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const caseItem = await prisma.case.findUnique({
      where: { id },
      include: {
        images: { select: { id: true, url: true, sort: true }, orderBy: { sort: 'asc' } },
      },
    });
    if (!caseItem) {
      return res.status(404).json({ error: 'Case not found' });
    }
    res.json(caseItem);
  } catch (error) {
    logger.error('Error fetching admin case:', error);
    res.status(500).json({ error: 'Failed to fetch case' });
  }
});

router.post('/cases', requireAdmin, async (req: Request, res: Response) => {
  try {
    const parsed = createCaseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }
    const data = parsed.data;
    const caseItem = await prisma.case.create({
      data: {
        title: data.title,
        description: data.description || null,
        location: data.location || null,
        price: data.price || null,
        imageBefore: data.imageBefore || null,
        imageAfter: data.imageAfter || null,
        status: data.status || 'pending',
      },
    });
    res.status(201).json(caseItem);
  } catch (error) {
    logger.error('Error creating case:', error);
    res.status(500).json({ error: 'Failed to create case' });
  }
});

router.put('/cases/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const parsed = updateCaseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }
    const data = parsed.data;
    const updateData: Record<string, unknown> = {};
    if (data.title !== undefined) updateData.title = data.title;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.location !== undefined) updateData.location = data.location;
    if (data.price !== undefined) updateData.price = data.price;
    if (data.imageBefore !== undefined) updateData.imageBefore = data.imageBefore;
    if (data.imageAfter !== undefined) updateData.imageAfter = data.imageAfter;
    if (data.status !== undefined) updateData.status = data.status;

    const caseItem = await prisma.case.update({
      where: { id },
      data: updateData,
    });
    res.json(caseItem);
  } catch (error) {
    logger.error('Error updating case:', error);
    res.status(500).json({ error: 'Failed to update case' });
  }
});

router.patch('/cases/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const parsed = updateCaseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }
    const data = parsed.data;
    const updateData: Record<string, unknown> = {};
    if (data.title !== undefined) updateData.title = data.title;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.location !== undefined) updateData.location = data.location;
    if (data.price !== undefined) updateData.price = data.price;
    if (data.imageBefore !== undefined) updateData.imageBefore = data.imageBefore;
    if (data.imageAfter !== undefined) updateData.imageAfter = data.imageAfter;
    if (data.status !== undefined) updateData.status = data.status;

    const caseItem = await prisma.case.update({
      where: { id },
      data: updateData,
    });
    res.json(caseItem);
  } catch (error) {
    logger.error('Error patching case:', error);
    res.status(500).json({ error: 'Failed to update case' });
  }
});

router.delete('/cases/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const caseItem = await prisma.case.findUnique({
      where: { id },
      select: { imageBefore: true, imageAfter: true },
    });
    if (!caseItem) {
      return res.status(404).json({ error: 'Case not found' });
    }
    await prisma.case.delete({ where: { id } });
    [caseItem.imageBefore, caseItem.imageAfter].forEach((filePath) => {
      if (!filePath) return;
      try {
        const filename = path.basename(filePath);
        const fullPath = path.join(uploadsDir, filename);
        if (fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
        }
      } catch (fileError: any) {
        if (fileError?.code !== 'EACCES') {
          throw fileError;
        }
      }
    });
    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting case:', error);
    res.status(500).json({ error: 'Failed to delete case' });
  }
});

router.post('/cases/:id/images', requireAdmin, imageUpload.single('image'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'File is required' });
    }
    const isValid = await verifyFileType(file.path, file.mimetype);
    if (!isValid) {
      try {
        fs.unlinkSync(file.path);
      } catch (fileError: any) {
        if (fileError?.code !== 'EACCES') {
          throw fileError;
        }
      }
      return res.status(400).json({ error: 'Invalid image content' });
    }
    const processedPath = await processImage(file.path);
    const imageUrl = `/uploads/${path.basename(processedPath)}`;
    const img = await prisma.caseImage.create({
      data: { caseId: id, url: imageUrl },
    });
    res.status(201).json(img);
  } catch (error: any) {
    logger.error('Error uploading case image:', error);
    res.status(500).json({ error: 'Failed to upload image' });
  }
});

router.delete('/cases/:id/images/:imageId', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const imageId = String(req.params.imageId);
    const img = await prisma.caseImage.findUnique({ where: { id: imageId } });
    if (!img || img.caseId !== id) {
      return res.status(404).json({ error: 'Image not found' });
    }
    const filename = path.basename(img.url);
    await prisma.caseImage.delete({ where: { id: imageId } });
    try {
      const fullPath = path.join(uploadsDir, filename);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    } catch (fileError: any) {
      if (fileError?.code !== 'EACCES') {
        throw fileError;
      }
    }
    res.status(204).send();
  } catch (error) {
    logger.error('Error removing case image:', error);
    res.status(500).json({ error: 'Failed to remove image' });
  }
});

router.post('/cases/:id/image-before', requireAdmin, imageUpload.single('image'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'File is required' });
    }
    const isValid = await verifyFileType(file.path, file.mimetype);
    if (!isValid) {
      try {
        fs.unlinkSync(file.path);
      } catch (fileError: any) {
        if (fileError?.code !== 'EACCES') {
          throw fileError;
        }
      }
      return res.status(400).json({ error: 'Invalid image content' });
    }
    const processedPath = await processImage(file.path);
    const imageUrl = `/uploads/${path.basename(processedPath)}`;
    const caseItem = await prisma.case.update({
      where: { id },
      data: { imageBefore: imageUrl },
    });
    res.json(caseItem);
  } catch (error: any) {
    logger.error('Error uploading before image:', error);
    res.status(500).json({ error: 'Failed to upload image' });
  }
});

router.post('/cases/:id/image-after', requireAdmin, imageUpload.single('image'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'File is required' });
    }
    const isValid = await verifyFileType(file.path, file.mimetype);
    if (!isValid) {
      try {
        fs.unlinkSync(file.path);
      } catch (fileError: any) {
        if (fileError?.code !== 'EACCES') {
          throw fileError;
        }
      }
      return res.status(400).json({ error: 'Invalid image content' });
    }
    const processedPath = await processImage(file.path);
    const imageUrl = `/uploads/${path.basename(processedPath)}`;
    const caseItem = await prisma.case.update({
      where: { id },
      data: { imageAfter: imageUrl },
    });
    res.json(caseItem);
  } catch (error: any) {
    logger.error('Error uploading after image:', error);
    res.status(500).json({ error: 'Failed to upload image' });
  }
});

router.patch('/cases/:id/status', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const parsed = z.object({ status: z.enum(caseStatusEnum), note: z.string().max(2000).optional().nullable() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid status' });
    const { status, note } = parsed.data;

    const caseItem = await prisma.case.update({
      where: { id },
      data: { status },
    });

    res.json(caseItem);
  } catch (error) {
    logger.error('Error updating case status:', error);
    res.status(500).json({ error: 'Failed to update case status' });
  }
});

export { adminAuthMiddleware as requireAdmin };
export default router;
