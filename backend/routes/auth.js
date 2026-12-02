import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body, validationResult } from 'express-validator';
import { pool } from '../db.js';
import { checkPasswordStrength } from '../utils/passwordRules.js';

const router = Router();
const makeToken = (u) => jwt.sign({ id: u.id, email: u.email }, process.env.JWT_SECRET, { expiresIn: '7d' });

// Sends the first validation error (if any) and returns true
const check = (req, res) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;
  res.status(400).json({ error: errors.array()[0].msg });
  return true;
};

router.post(
  '/register',
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
  body('email').trim().isEmail().withMessage('Enter a valid email').normalizeEmail(),
  body('password').custom((value, { req }) => {
    const problem = checkPasswordStrength(value, req.body.email);
    if (problem) throw new Error(problem);
    return true;
  }),
  body('confirmPassword').custom((value, { req }) => {
    if (value !== req.body.password) throw new Error('Passwords do not match');
    return true;
  }),
  async (req, res, next) => {
    try {
      if (check(req, res)) return;
      const { name, email, password } = req.body;
      const [exists] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
      if (exists.length) return res.status(409).json({ error: 'Email already registered' });

      const hash = await bcrypt.hash(password, 10);
      const [result] = await pool.query(
        'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', [name, email, hash]);
      const user = { id: result.insertId, name, email };
      res.status(201).json({ token: makeToken(user), user });
    } catch (e) { next(e); }
  }
);

router.post(
  '/login',
  body('email').trim().isEmail().withMessage('Enter a valid email').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
  async (req, res, next) => {
    try {
      if (check(req, res)) return;
      const { email, password } = req.body;
      const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
      const u = rows[0];
      // Same message for wrong email or wrong password (don't reveal which)
      if (!u || !(await bcrypt.compare(password, u.password_hash)))
        return res.status(401).json({ error: 'Invalid email or password' });
      const user = { id: u.id, name: u.name, email: u.email };
      res.json({ token: makeToken(user), user });
    } catch (e) { next(e); }
  }
);

export default router;
