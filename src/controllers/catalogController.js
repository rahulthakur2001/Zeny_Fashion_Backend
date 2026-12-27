import mongoose from 'mongoose';
import { config } from '../config/env.js';
import { HttpError } from '../middleware/errors.js';
import Category from '../models/Category.js';
import Look from '../models/Look.js';
import Product from '../models/Product.js';
import Settings from '../models/Settings.js';
import { razorpayReady } from '../utils/razorpay.js';
import { escapeRegex } from '../utils/text.js';

// What a product card needs. Leaving out the long texts keeps list pages small.
const CARD_FIELDS =
  'name slug price mrp images colour sizes fit isNewArrival ratingAverage ratingCount createdAt';

const SORT_ORDERS = {
  featured: { isFeatured: -1, createdAt: -1, _id: -1 },
  newest: { createdAt: -1, _id: -1 },
  popular: { sold: -1, _id: -1 },
  'price-low': { price: 1, _id: 1 },
  'price-high': { price: -1, _id: 1 },
};

const PAGE_SIZE = 16;

// "S,M,L" becomes ['S', 'M', 'L']
const toList = (value) =>
  String(value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 60);

// Everything here is for men, so in "shirt for men" only the first word says what to look for.
const FILLER = /^(men|mens|men['’]s|man|for|in|with|and|the|a)$/;

// Every word must appear somewhere: name, tags, colour, fabric, fit or category.
async function searchFilter(text) {
  const words = text
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word && !FILLER.test(word))
    .slice(0, 6);
  if (words.length === 0) return {}; // only "men" was typed: show everything

  const conditions = words.map(async (word) => {
    const pattern = new RegExp(escapeRegex(word.replace(/s$/, '')), 'i'); // "tees" also finds "tee"
    const categories = await Category.find({ name: pattern }).distinct('_id');
    return {
      $or: [
        { name: pattern },
        { tags: pattern },
        { 'colour.name': pattern },
        { 'colour.family': pattern },
        { fabric: pattern },
        { fit: pattern },
        { category: { $in: categories } },
      ],
    };
  });
  return { $and: await Promise.all(conditions) };
}

// Where the visitor is: a category, a search, new arrivals or sale.
async function placeFilter(query) {
  const filter = { isActive: true };

  const categorySlugs = toList(query.category);
  if (categorySlugs.length) {
    filter.category = {
      $in: await Category.find({ slug: { $in: categorySlugs } }).distinct('_id'),
    };
  }
  if (query.only === 'new') filter.isNewArrival = true;
  if (query.only === 'sale') filter.$expr = { $gt: ['$mrp', '$price'] };

  const search = String(query.q ?? '')
    .trim()
    .slice(0, 80);
  if (search) Object.assign(filter, await searchFilter(search));

  return filter;
}

// What the visitor ticked in the filter panel.
function pickedFilter(query) {
  const filter = {};
  const sizes = toList(query.size);
  const colours = toList(query.colour);
  const fits = toList(query.fit);
  const minPrice = Number(query.minPrice) || 0;
  const maxPrice = Number(query.maxPrice) || 0;

  if (sizes.length) filter.sizes = { $elemMatch: { size: { $in: sizes }, stock: { $gt: 0 } } };
  if (colours.length) filter['colour.family'] = { $in: colours };
  if (fits.length) filter.fit = { $in: fits };
  if (minPrice || maxPrice) {
    filter.price = { ...(minPrice && { $gte: minPrice }), ...(maxPrice && { $lte: maxPrice }) };
  }
  return filter;
}

export async function listProducts(req, res) {
  const { query } = req;

  // Favourites page: just these products, no filters.
  if (query.ids !== undefined) {
    const ids = toList(query.ids).filter((id) => mongoose.isValidObjectId(id));
    const products = await Product.find({ _id: { $in: ids }, isActive: true })
      .select(CARD_FIELDS)
      .lean();
    return res.json({ products, total: products.length, page: 1, pages: 1 });
  }

  const place = await placeFilter(query);
  const filter = { ...place, ...pickedFilter(query) };
  const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || PAGE_SIZE, 1), 48);
  const page = Math.max(Number.parseInt(query.page, 10) || 1, 1);
  const sort = SORT_ORDERS[query.sort] ?? SORT_ORDERS.featured;

  const [products, total, sizes, colours, fits] = await Promise.all([
    Product.find(filter)
      .select(CARD_FIELDS)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
    Product.distinct('sizes.size', place),
    Product.distinct('colour.family', place),
    Product.distinct('fit', place),
  ]);

  res.json({
    products,
    total,
    page,
    pages: Math.max(Math.ceil(total / limit), 1),
    options: { sizes, colours: colours.filter(Boolean), fits: fits.filter(Boolean) },
  });
}

export async function getProduct(req, res) {
  const product = await Product.findOne({ slug: req.params.slug, isActive: true })
    .populate('category', 'name slug isActive')
    .lean();
  if (!product) throw new HttpError(404, 'Product not found.');

  const isAnotherProduct = { isActive: true, _id: { $ne: product._id } };
  const [otherColours, look, related] = await Promise.all([
    product.styleCode
      ? Product.find({ ...isAnotherProduct, styleCode: product.styleCode })
          .select('slug colour images')
          .lean()
      : [],
    Look.findOne({ isActive: true, 'pieces.product': product._id })
      .populate({ path: 'pieces.product', select: CARD_FIELDS, match: isAnotherProduct })
      .lean(),
    Product.find({ ...isAnotherProduct, category: product.category?._id })
      .select(CARD_FIELDS)
      .sort({ sold: -1 })
      .limit(8)
      .lean(),
  ]);

  res.json({
    product,
    otherColours,
    wornWith: look?.pieces.map((piece) => piece.product).filter(Boolean) ?? [],
    related,
  });
}

export async function listCategories(req, res) {
  const [categories, counts] = await Promise.all([
    Category.find({ isActive: true }).sort({ order: 1, name: 1 }).lean(),
    Product.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
  ]);
  const countById = new Map(counts.map((entry) => [String(entry._id), entry.count]));

  res.json({
    categories: categories.map((category) => ({
      ...category,
      productCount: countById.get(String(category._id)) ?? 0,
    })),
  });
}

const activeLooks = async () => {
  const looks = await Look.find({ isActive: true })
    .sort({ order: 1, createdAt: 1 })
    .populate({ path: 'pieces.product', select: CARD_FIELDS, match: { isActive: true } })
    .lean();

  // A product can be hidden or deleted after the look was made.
  return looks
    .map((look) => ({ ...look, pieces: look.pieces.filter((piece) => piece.product) }))
    .filter((look) => look.pieces.length > 0);
};

// "Cotton jersey, 240 GSM" becomes { name: 'Cotton jersey', weight: 240 }
function readFabric(text) {
  const [, name, weight] = text.match(/^([^,]+),.*?(\d+) GSM/i);
  return { name, weight: Number(weight) };
}

// Different fabrics from light to heavy, each with a product made from it.
const weighedCloths = async () => {
  const products = await Product.find({ isActive: true, fabric: /^[^,]+,.*\d+ GSM/i })
    .select('name slug colour fabric')
    .sort({ isFeatured: -1, createdAt: -1 })
    .lean();

  const cloths = new Map(); // fabric name -> cloth, so every fabric appears once
  for (const { name, slug, colour, fabric } of products) {
    const cloth = readFabric(fabric);
    if (cloths.has(cloth.name)) continue;
    cloths.set(cloth.name, { ...cloth, colour: colour.hex, product: { name, slug } });
  }
  return [...cloths.values()].slice(0, 6).sort((a, b) => a.weight - b.weight);
};

// Everything the home page shows, in one request.
export async function getHome(req, res) {
  const [rail, newArrivals, bestSellers, looks, cloths] = await Promise.all([
    Product.find({ isActive: true, showOnRail: true, 'cutout.url': { $ne: '' } })
      .select(`${CARD_FIELDS} cutout`)
      .sort({ isFeatured: -1, createdAt: -1 })
      .limit(14)
      .lean(),
    Product.find({ isActive: true, isNewArrival: true })
      .select(CARD_FIELDS)
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
    Product.find({ isActive: true })
      .select(CARD_FIELDS)
      .sort({ sold: -1, isFeatured: -1 })
      .limit(8)
      .lean(),
    activeLooks(),
    weighedCloths(),
  ]);
  res.json({ rail, newArrivals, bestSellers, looks, cloths });
}

export async function getSettings(req, res) {
  const settings = await Settings.get();
  const { _id, __v, createdAt, updatedAt, ...visible } = settings.toObject();

  res.json({
    settings: {
      ...visible,
      payments: {
        cod: settings.codEnabled,
        online: settings.onlinePaymentEnabled && razorpayReady,
      },
      razorpayKeyId: razorpayReady ? config.razorpay.keyId : '',
    },
  });
}
