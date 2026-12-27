import jwt from 'jsonwebtoken';
import { config, isProduction } from '../config/env.js';
import User from '../models/User.js';
import { HttpError } from './errors.js';

const COOKIE_NAME = 'zenvy_token';
const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

const cookieOptions = {
  httpOnly: true, // JavaScript in the browser cannot read it
  sameSite: 'lax', // other websites cannot send it with their forms
  secure: isProduction,
  path: '/',
};

export function setLoginCookie(res, user) {
  const token = jwt.sign({ id: user._id }, config.jwtSecret, { expiresIn: '7d' });
  res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: SEVEN_DAYS });
}

export function clearLoginCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions);
}

// Runs on every API request. Sets req.user when someone is logged in and never blocks the request.
export async function loadUser(req, res, next) {
  const token = req.cookies[COOKIE_NAME];
  if (!token) return next();

  let login;
  try {
    login = jwt.verify(token, config.jwtSecret);
  } catch {
    return next(); // expired or edited token: treat as logged out
  }

  const user = await User.findById(login.id);
  const loginIsOlderThanPassword = user?.passwordChangedAt > login.iat * 1000;
  if (user && !user.isBlocked && !loginIsOlderThanPassword) req.user = user;
  next();
}

export function requireLogin(req, res, next) {
  if (!req.user) throw new HttpError(401, 'Please log in first.');
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) throw new HttpError(401, 'Please log in first.');
  if (req.user.role !== 'admin') throw new HttpError(403, 'This area is for the shop admin.');
  next();
}
