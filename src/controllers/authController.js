import crypto from 'node:crypto';
import { waitUntil } from '@vercel/functions';
import { clearLoginCookie, setLoginCookie } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import User from '../models/User.js';
import { sendPasswordResetEmail } from '../utils/email.js';

const THIRTY_MINUTES = 30 * 60 * 1000;

// Only these fields ever leave the server.
const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
});

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

export async function register(req, res) {
  if (await User.exists({ email: req.body.email })) {
    throw new HttpError(409, 'You already have an account with this email. Please log in.');
  }
  const user = await User.create(req.body);
  setLoginCookie(res, user);
  res.status(201).json({ user: publicUser(user) });
}

export async function login(req, res) {
  const user = await User.findOne({ email: req.body.email }).select('+password');
  if (!user || !(await user.checkPassword(req.body.password))) {
    throw new HttpError(401, 'Email or password is not correct.');
  }
  if (user.isBlocked) throw new HttpError(403, 'This account is on hold. Please contact us.');

  setLoginCookie(res, user);
  res.json({ user: publicUser(user) });
}

export function logout(req, res) {
  clearLoginCookie(res);
  res.json({ message: 'Logged out' });
}

export function getMe(req, res) {
  res.json({ user: req.user ? publicUser(req.user) : null });
}

export async function updateProfile(req, res) {
  req.user.set(req.body);
  await req.user.save();
  res.json({ user: publicUser(req.user) });
}

async function savePassword(user, password) {
  user.password = password;
  user.resetTokenHash = undefined;
  user.resetTokenExpires = undefined;
  // One second back, so the login cookie made right after this still counts as newer.
  user.passwordChangedAt = new Date(Date.now() - 1000);
  await user.save();
}

export async function changePassword(req, res) {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.checkPassword(req.body.currentPassword))) {
    throw new HttpError(400, 'Your current password is not correct.');
  }
  await savePassword(user, req.body.newPassword);
  setLoginCookie(res, user);
  res.json({ message: 'Password changed.' });
}

export async function forgotPassword(req, res) {
  const user = await User.findOne({ email: req.body.email });
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    user.resetTokenHash = hashToken(token); // the database never holds the real token
    user.resetTokenExpires = new Date(Date.now() + THIRTY_MINUTES);
    await user.save();
    waitUntil(sendPasswordResetEmail(user, token));
  }
  // Same answer either way, so nobody can use this form to find out who shops here.
  res.json({ message: 'If this email has an account, a reset link is on its way.' });
}

export async function resetPassword(req, res) {
  const user = await User.findOne({
    resetTokenHash: hashToken(req.body.token),
    resetTokenExpires: { $gt: new Date() },
  });
  if (!user) throw new HttpError(400, 'This link has expired. Please ask for a new one.');

  await savePassword(user, req.body.password);
  setLoginCookie(res, user);
  res.json({ user: publicUser(user) });
}
