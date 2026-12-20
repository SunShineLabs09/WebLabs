import { Router } from 'express';
import { prisma } from '../db.js';

export const productsRouter = Router();

const include = { category: { select: { slug: true, name: true } } } as const;

productsRouter.get('/', async (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  const products = await prisma.product.findMany({
    where: { isActive: true, ...(category ? { category: { slug: category } } : {}) },
    include,
    orderBy: { createdAt: 'asc' },
  });
  res.json({ products });
});

productsRouter.get('/:slug', async (req, res) => {
  const product = await prisma.product.findFirst({
    where: { slug: req.params.slug, isActive: true },
    include,
  });
  if (!product) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Product not found' });
    return;
  }
  res.json({ product });
});
