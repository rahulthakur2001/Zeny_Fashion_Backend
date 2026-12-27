import { HttpError } from '../../middleware/errors.js';
import Coupon from '../../models/Coupon.js';
import Settings from '../../models/Settings.js';
import { refreshStorefront } from '../../utils/refreshStorefront.js';

// ---------- Coupons ----------

export async function listCoupons(req, res) {
  res.json({ coupons: await Coupon.find().sort({ createdAt: -1 }).lean() });
}

export async function createCoupon(req, res) {
  res.status(201).json({ coupon: await Coupon.create(req.body) });
}

export async function updateCoupon(req, res) {
  const coupon = await Coupon.findByIdAndUpdate(req.params.id, req.body, {
    returnDocument: 'after',
  });
  if (!coupon) throw new HttpError(404, 'Coupon not found.');
  res.json({ coupon });
}

export async function deleteCoupon(req, res) {
  await Coupon.deleteOne({ _id: req.params.id });
  res.json({ message: 'Coupon deleted.' });
}

// ---------- Settings ----------

export async function getSettings(req, res) {
  res.json({ settings: await Settings.get() });
}

export async function updateSettings(req, res) {
  const settings = await Settings.get();
  settings.set(req.body);
  await settings.save();
  await refreshStorefront();
  res.json({ settings });
}
