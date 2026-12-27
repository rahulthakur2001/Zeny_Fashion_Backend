import { HttpError } from '../middleware/errors.js';
import Product from '../models/Product.js';

// Takes the ordered pieces out of stock.
// The stock check is part of the update itself, so two customers can never buy the same last piece.
export async function takeStock(items) {
  const taken = [];

  for (const item of items) {
    const result = await Product.updateOne(
      {
        _id: item.product,
        sizes: { $elemMatch: { size: item.size, stock: { $gte: item.qty } } },
      },
      { $inc: { 'sizes.$.stock': -item.qty, sold: item.qty } },
    );

    if (result.modifiedCount === 0) {
      await returnStock(taken);
      throw new HttpError(409, `${item.name} in size ${item.size} just sold out.`);
    }
    taken.push(item);
  }
}

export async function returnStock(items) {
  for (const item of items) {
    await Product.updateOne(
      { _id: item.product, 'sizes.size': item.size },
      { $inc: { 'sizes.$.stock': item.qty, sold: -item.qty } },
    );
  }
}
