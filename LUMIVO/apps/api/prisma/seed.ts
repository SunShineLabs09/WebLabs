/**
 * LUMIVO catalogue seed — DEMO ONLY.
 * All prices are illustrative INR paise. Replace with approved business prices.
 * Re-running this script updates the same demo records.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const DEMO_NOTE = 'Illustrative LUMIVO demo catalogue item. Confirm material, dimensions, tax classification and final price before sale.';

const categories = [
  { slug: 'zebra-blinds', name: 'Zebra Blinds' },
  { slug: 'roller-blinds', name: 'Roller Blinds' },
  { slug: 'vertical-blinds', name: 'Vertical Blinds' },
  { slug: 'venetian-blinds', name: 'Venetian Blinds' },
  { slug: 'custom-doors', name: 'Custom Doors' },
  { slug: 'ready-made-doors', name: 'Ready-made Doors' },
  { slug: 'curtains', name: 'Curtains' },
  { slug: 'blackout-curtains', name: 'Blackout Curtains' },
] as const;

const products = [
  { sku: 'LUM-DEMO-ZEB-001', slug: 'signature-zebra-blind', name: 'Signature Zebra Blind', priceMinor: 189900, compareAtMinor: 229900, taxRateBps: 1200, stock: 20, category: 'zebra-blinds' },
  { sku: 'LUM-DEMO-ZEB-002', slug: 'dual-tone-zebra-blind', name: 'Dual-tone Zebra Blind', priceMinor: 219900, compareAtMinor: null, taxRateBps: 1200, stock: 15, category: 'zebra-blinds' },
  { sku: 'LUM-DEMO-ROL-001', slug: 'classic-roller-blind', name: 'Classic Roller Blind', priceMinor: 149900, compareAtMinor: null, taxRateBps: 1200, stock: 30, category: 'roller-blinds' },
  { sku: 'LUM-DEMO-ROL-002', slug: 'textured-roller-blind', name: 'Textured Roller Blind', priceMinor: 179900, compareAtMinor: 199900, taxRateBps: 1200, stock: 18, category: 'roller-blinds' },
  { sku: 'LUM-DEMO-VERT-001', slug: 'modern-vertical-blind', name: 'Modern Vertical Blind', priceMinor: 199900, compareAtMinor: null, taxRateBps: 1200, stock: 12, category: 'vertical-blinds' },
  { sku: 'LUM-DEMO-VERT-002', slug: 'woven-vertical-blind', name: 'Woven Vertical Blind', priceMinor: 229900, compareAtMinor: null, taxRateBps: 1200, stock: 10, category: 'vertical-blinds' },
  { sku: 'LUM-DEMO-VEN-001', slug: 'aluminium-venetian-blind', name: 'Aluminium Venetian Blind', priceMinor: 249900, compareAtMinor: null, taxRateBps: 1800, stock: 16, category: 'venetian-blinds' },
  { sku: 'LUM-DEMO-VEN-002', slug: 'wood-finish-venetian-blind', name: 'Wood-finish Venetian Blind', priceMinor: 289900, compareAtMinor: null, taxRateBps: 1800, stock: 8, category: 'venetian-blinds' },
  { sku: 'LUM-DEMO-CDR-001', slug: 'custom-panel-door', name: 'Custom Panel Door', priceMinor: 899900, compareAtMinor: null, taxRateBps: 1800, stock: 5, category: 'custom-doors' },
  { sku: 'LUM-DEMO-CDR-002', slug: 'custom-glass-door', name: 'Custom Glass Door', priceMinor: 1199900, compareAtMinor: null, taxRateBps: 1800, stock: 4, category: 'custom-doors' },
  { sku: 'LUM-DEMO-RDR-001', slug: 'minimal-ready-made-door', name: 'Minimal Ready-made Door', priceMinor: 649900, compareAtMinor: null, taxRateBps: 1800, stock: 8, category: 'ready-made-doors' },
  { sku: 'LUM-DEMO-RDR-002', slug: 'classic-ready-made-door', name: 'Classic Ready-made Door', priceMinor: 729900, compareAtMinor: null, taxRateBps: 1800, stock: 6, category: 'ready-made-doors' },
  { sku: 'LUM-DEMO-CUR-001', slug: 'linen-look-curtain', name: 'Linen-look Curtain', priceMinor: 129900, compareAtMinor: null, taxRateBps: 1200, stock: 25, category: 'curtains' },
  { sku: 'LUM-DEMO-CUR-002', slug: 'sheer-daylight-curtain', name: 'Sheer Daylight Curtain', priceMinor: 99900, compareAtMinor: null, taxRateBps: 1200, stock: 30, category: 'curtains' },
  { sku: 'LUM-DEMO-BLK-001', slug: 'premium-blackout-curtain', name: 'Premium Blackout Curtain', priceMinor: 199900, compareAtMinor: null, taxRateBps: 1200, stock: 20, category: 'blackout-curtains' },
  { sku: 'LUM-DEMO-BLK-002', slug: 'thermal-blackout-curtain', name: 'Thermal Blackout Curtain', priceMinor: 239900, compareAtMinor: null, taxRateBps: 1200, stock: 12, category: 'blackout-curtains' },
] as const;

async function main() {
  const categoryIds = new Map<string, string>();
  for (const category of categories) {
    const row = await prisma.category.upsert({
      where: { slug: category.slug },
      update: { name: category.name, isDemo: true },
      create: { ...category, isDemo: true },
    });
    categoryIds.set(category.slug, row.id);
  }

  for (const product of products) {
    const categoryId = categoryIds.get(product.category);
    if (!categoryId) throw new Error(`Missing category ${product.category}`);
    const data = {
      slug: product.slug,
      name: product.name,
      description: `${product.name}. ${DEMO_NOTE}`,
      priceMinor: product.priceMinor,
      compareAtMinor: product.compareAtMinor,
      currency: 'INR',
      taxRateBps: product.taxRateBps,
      stock: product.stock,
      isActive: true,
      isDemo: true,
      categoryId,
    };
    await prisma.product.upsert({ where: { sku: product.sku }, update: data, create: { sku: product.sku, ...data } });
  }

  const coupons = [
    { code: 'LUMIVO10', type: 'PERCENT' as const, value: 1000, minSubtotalMinor: 0 },
    { code: 'LUMIVO200', type: 'FIXED' as const, value: 20000, minSubtotalMinor: 100000 },
  ];
  for (const coupon of coupons) {
    await prisma.coupon.upsert({ where: { code: coupon.code }, update: { ...coupon, isActive: true, isDemo: true }, create: { ...coupon, isActive: true, isDemo: true } });
  }

  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword || adminPassword.length < 16) {
    throw new Error('Set SEED_ADMIN_EMAIL and a SEED_ADMIN_PASSWORD of at least 16 characters in apps/api/.env before seeding.');
  }
  const passwordHash = await bcrypt.hash(adminPassword, 12);
  await prisma.adminUser.upsert({
    where: { email: adminEmail },
    update: { passwordHash, name: 'LUMIVO Demo Admin', role: 'ADMIN' },
    create: { email: adminEmail, passwordHash, name: 'LUMIVO Demo Admin', role: 'ADMIN' },
  });

  console.log(`Seeded ${categories.length} demo categories, ${products.length} demo products, ${coupons.length} demo coupons and one demo admin.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => { await prisma.$disconnect(); });
