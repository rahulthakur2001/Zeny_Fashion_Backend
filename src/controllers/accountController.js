import { HttpError } from '../middleware/errors.js';
import Product from '../models/Product.js';
import User from '../models/User.js';

// ---------- Addresses ----------

function makeOnlyDefault(user, chosen) {
  for (const address of user.addresses) address.isDefault = address === chosen;
}

export function listAddresses(req, res) {
  res.json({ addresses: req.user.addresses });
}

export async function addAddress(req, res) {
  if (req.user.addresses.length >= 10) throw new HttpError(400, 'You can save up to 10 addresses.');

  req.user.addresses.push(req.body);
  const added = req.user.addresses.at(-1);
  if (added.isDefault || req.user.addresses.length === 1) makeOnlyDefault(req.user, added);

  await req.user.save();
  res.status(201).json({ addresses: req.user.addresses });
}

export async function updateAddress(req, res) {
  const address = req.user.addresses.id(req.params.id);
  if (!address) throw new HttpError(404, 'Address not found.');

  address.set(req.body);
  if (address.isDefault) makeOnlyDefault(req.user, address);

  await req.user.save();
  res.json({ addresses: req.user.addresses });
}

export async function deleteAddress(req, res) {
  const address = req.user.addresses.id(req.params.id);
  if (!address) throw new HttpError(404, 'Address not found.');

  const wasDefault = address.isDefault;
  address.deleteOne();
  if (wasDefault && req.user.addresses.length > 0) makeOnlyDefault(req.user, req.user.addresses[0]);

  await req.user.save();
  res.json({ addresses: req.user.addresses });
}

// ---------- Favourites ----------

export async function addToWishlist(req, res) {
  if (!(await Product.exists({ _id: req.params.productId }))) {
    throw new HttpError(404, 'Product not found.');
  }
  await User.updateOne({ _id: req.user._id }, { $addToSet: { wishlist: req.params.productId } });
  res.json({ message: 'Added to favourites' });
}

export async function removeFromWishlist(req, res) {
  await User.updateOne({ _id: req.user._id }, { $pull: { wishlist: req.params.productId } });
  res.json({ message: 'Removed from favourites' });
}

// Favourites chosen before logging in are kept in the browser. This joins both lists after login.
export async function syncWishlist(req, res) {
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $addToSet: { wishlist: { $each: req.body.ids } } },
    { returnDocument: 'after' },
  );
  res.json({ ids: user.wishlist });
}
