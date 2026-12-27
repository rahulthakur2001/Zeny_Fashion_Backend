import { HttpError } from '../../middleware/errors.js';
import Category from '../../models/Category.js';
import Look from '../../models/Look.js';
import Product, { LOW_STOCK } from '../../models/Product.js';
import { refreshStorefront } from '../../utils/refreshStorefront.js';
import { saveImage } from '../../utils/saveImage.js';
import { escapeRegex, uniqueSlug } from '../../utils/text.js';

const PAGE_SIZE = 20;

// ---------- Products ----------

export async function listProducts(req, res) {
  const { q = '', category = '', show = '' } = req.query;
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);

  const filter = {};
  if (q) {
    const pattern = new RegExp(escapeRegex(String(q)), 'i');
    filter.$or = [{ name: pattern }, { 'colour.name': pattern }, { styleCode: pattern }];
  }
  if (category) filter.category = String(category);
  if (show === 'hidden') filter.isActive = false;
  if (show === 'low') filter['sizes.stock'] = { $lte: LOW_STOCK };

  const [products, total] = await Promise.all([
    Product.find(filter)
      .populate('category', 'name')
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    Product.countDocuments(filter),
  ]);
  res.json({ products, total, page, pages: Math.max(Math.ceil(total / PAGE_SIZE), 1) });
}

export async function getProduct(req, res) {
  const product = await Product.findById(req.params.id).lean();
  if (!product) throw new HttpError(404, 'Product not found.');
  res.json({ product });
}

export async function createProduct(req, res) {
  const slug = await uniqueSlug(
    Product,
    req.body.slug || `${req.body.name} ${req.body.colour.name}`,
  );
  const product = await Product.create({ ...req.body, slug });
  await refreshStorefront();
  res.status(201).json({ product });
}

export async function updateProduct(req, res) {
  const product = await Product.findById(req.params.id);
  if (!product) throw new HttpError(404, 'Product not found.');

  // The address of a product only changes when the admin edits it, so shared links keep working.
  const slug = req.body.slug ? await uniqueSlug(Product, req.body.slug, product._id) : product.slug;
  product.set({ ...req.body, slug });
  await product.save();
  await refreshStorefront();
  res.json({ product });
}

export async function deleteProduct(req, res) {
  await Product.deleteOne({ _id: req.params.id });
  await Look.updateMany({}, { $pull: { pieces: { product: req.params.id } } });
  await refreshStorefront();
  res.json({ message: 'Product deleted.' });
}

export async function uploadPictures(req, res) {
  if (!req.files?.length) throw new HttpError(400, 'Please choose at least one picture.');
  const pictures = await Promise.all(req.files.map(saveImage));
  res.status(201).json({ pictures });
}

// ---------- Categories ----------

export async function listCategories(req, res) {
  const categories = await Category.find().sort({ order: 1, name: 1 }).lean();
  const counts = await Product.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]);
  const countById = new Map(counts.map((entry) => [String(entry._id), entry.count]));
  res.json({
    categories: categories.map((c) => ({ ...c, productCount: countById.get(String(c._id)) ?? 0 })),
  });
}

export async function createCategory(req, res) {
  const slug = await uniqueSlug(Category, req.body.slug || req.body.name);
  const category = await Category.create({ ...req.body, slug });
  await refreshStorefront();
  res.status(201).json({ category });
}

export async function updateCategory(req, res) {
  const category = await Category.findById(req.params.id);
  if (!category) throw new HttpError(404, 'Category not found.');

  const slug = req.body.slug
    ? await uniqueSlug(Category, req.body.slug, category._id)
    : category.slug;
  category.set({ ...req.body, slug });
  await category.save();
  await refreshStorefront();
  res.json({ category });
}

export async function deleteCategory(req, res) {
  const productCount = await Product.countDocuments({ category: req.params.id });
  if (productCount > 0) {
    throw new HttpError(400, `Move or delete its ${productCount} products first.`);
  }
  await Category.deleteOne({ _id: req.params.id });
  await refreshStorefront();
  res.json({ message: 'Category deleted.' });
}

// ---------- Runway looks ----------

export async function listLooks(req, res) {
  const looks = await Look.find()
    .sort({ order: 1, createdAt: 1 })
    .populate('pieces.product', 'name colour images price')
    .lean();
  res.json({ looks });
}

export async function createLook(req, res) {
  const look = await Look.create(req.body);
  await refreshStorefront();
  res.status(201).json({ look });
}

export async function updateLook(req, res) {
  const look = await Look.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after' });
  if (!look) throw new HttpError(404, 'Look not found.');
  await refreshStorefront();
  res.json({ look });
}

export async function deleteLook(req, res) {
  await Look.deleteOne({ _id: req.params.id });
  await refreshStorefront();
  res.json({ message: 'Look deleted.' });
}
