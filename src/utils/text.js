export function makeSlug(text) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

// "boxy-tee", or "boxy-tee-2" when another document already uses it.
export async function uniqueSlug(Model, text, ignoreId = null) {
  const base = makeSlug(text) || 'item';
  let slug = base;
  for (let n = 2; await Model.exists({ slug, _id: { $ne: ignoreId } }); n++) {
    slug = `${base}-${n}`;
  }
  return slug;
}

// Lets us put text typed by a visitor into a regular expression safely.
export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// What was typed into a search box of the admin panel, as a pattern. Phone numbers are stored as
// 10 digits, so "+91 98765 43210" has to become "9876543210" to be found.
export function searchPattern(typed) {
  const text = String(typed).trim();
  const digits = text.replace(/\D/g, '');
  const isPhone = /^[\d\s+-]+$/.test(text) && digits.length >= 10;
  return new RegExp(escapeRegex(isPhone ? digits.slice(-10) : text), 'i');
}

export const rupees = (amount) => `₹${Number(amount).toLocaleString('en-IN')}`;
