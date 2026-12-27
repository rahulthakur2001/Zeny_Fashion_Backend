// Fills an empty shop with the demo catalogue and creates the first admin account.
//   npm run seed             only works while the shop has no products
//   npm run seed -- --fresh  replaces products, categories, looks and coupons. Orders and customers stay.
import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { config } from '../config/env.js';
import Category from '../models/Category.js';
import Coupon from '../models/Coupon.js';
import Look from '../models/Look.js';
import Product from '../models/Product.js';
import Settings from '../models/Settings.js';
import User from '../models/User.js';
import { refreshStorefront } from '../utils/refreshStorefront.js';
import { makeSlug } from '../utils/text.js';
import garments from './garments.json' with { type: 'json' };
import { lookbook, looks } from './looks.js';
import { categories, coupons, products } from './products.js';

const HOUR = 60 * 60 * 1000;
const picture = (garment, view) => `/garments/${garment}-${view}.webp`;

async function createAdmin() {
  const { email, password } = config.admin;
  if (!email || !password) {
    console.log('No admin created: set ADMIN_EMAIL and ADMIN_PASSWORD in server/.env first.');
    return;
  }
  if (await User.exists({ email: email.toLowerCase() })) {
    console.log(`Admin account already exists: ${email}`);
    return;
  }
  await User.create({ name: 'Admin', email, password, role: 'admin' });
  console.log(`Admin account created: ${email} (password is in server/.env)`);
}

function buildProduct(item, index, categoryIds) {
  const { garment, category, sizes, colour, ...rest } = item;
  const title = `${item.name} in ${colour.name}`;

  return {
    ...rest,
    colour,
    slug: makeSlug(`${item.name} ${colour.name}`),
    category: categoryIds[category],
    sizes: Object.entries(sizes).map(([size, stock]) => ({ size, stock })),
    images: [
      { url: picture(garment, 'front'), alt: `${title}, front` },
      { url: picture(garment, 'back'), alt: `${title}, back` },
      { url: picture(garment, 'detail'), alt: `${title}, close-up of the cloth` },
    ],
    cutout: {
      url: picture(garment, 'cutout'),
      backUrl: picture(garment, 'cutout-back'),
      ...garments[garment],
    },
    createdAt: new Date(Date.now() - index * HOUR), // keeps the order of the list under "Newest"
  };
}

// Creates the default settings on the first run. Your own settings are never overwritten.
async function fillSettings() {
  const settings = await Settings.get();
  if (settings.lookbook.length > 0) return;
  settings.lookbook = lookbook;
  await settings.save();
}

async function fillCatalogue() {
  await Promise.all([Category, Product, Look, Coupon].map((model) => model.deleteMany({})));

  const savedCategories = await Category.insertMany(
    categories.map(({ garment, ...category }, order) => ({
      ...category,
      order,
      image: picture(garment, 'cutout'),
    })),
  );
  const categoryIds = Object.fromEntries(savedCategories.map(({ slug, _id }) => [slug, _id]));

  const savedProducts = await Product.insertMany(
    products.map((item, index) => buildProduct(item, index, categoryIds)),
  );
  const productIds = Object.fromEntries(
    products.map(({ garment }, index) => [garment, savedProducts[index]._id]),
  );

  await Look.insertMany(
    looks.map((look, order) => ({
      ...look,
      order,
      pieces: look.pieces.map(({ garment, x, y }) => ({ product: productIds[garment], x, y })),
    })),
  );
  await Coupon.insertMany(coupons);
  console.log(
    `Added ${savedProducts.length} products, ${savedCategories.length} categories, ${looks.length} looks.`,
  );
}

await connectDb();
await createAdmin();
await fillSettings();

const hasProducts = await Product.exists({});
if (hasProducts && !process.argv.includes('--fresh')) {
  console.log(
    'The shop already has products, so nothing was changed. Use "npm run seed -- --fresh" to replace them.',
  );
} else {
  await fillCatalogue();
}
await refreshStorefront();
await mongoose.disconnect();
