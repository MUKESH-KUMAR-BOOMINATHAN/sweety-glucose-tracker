const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { pool } = require('../db/pool');
const config = require('../config');
const AppError = require('../utils/AppError');

const BCRYPT_COST = config.bcryptCost;
const TOKEN_TTL_SECONDS = 24 * 60 * 60; // 1 day

// Compared against when the email is unknown, so "no such user" and "wrong password"
// take about the same time and cannot be told apart by timing.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_COST);

// Only these columns ever leave the server. password_hash is never included.
const toPublicUser = (row) => ({ id: row.id, name: row.name, email: row.email, role: row.role });

async function register({ name, email, password }) {
  const existing = await pool.query('SELECT 1 FROM users WHERE email = $1', [email]);
  if (existing.rowCount > 0) {
    throw new AppError(409, 'An account with this email already exists.', 'email');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const { rows } = await pool.query(
    'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email, role',
    [name, email, passwordHash],
  );
  return toPublicUser(rows[0]);
}

async function login({ email, password }) {
  const { rows } = await pool.query(
    'SELECT id, name, email, role, password_hash FROM users WHERE email = $1',
    [email],
  );
  const user = rows[0];
  const matches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

  if (!user || !matches) {
    throw new AppError(401, 'Invalid email or password.');
  }
  return toPublicUser(user);
}

async function findById(id) {
  const { rows } = await pool.query('SELECT id, name, email, role FROM users WHERE id = $1', [id]);
  return rows[0] ? toPublicUser(rows[0]) : null;
}

function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, config.jwtSecret, { expiresIn: TOKEN_TTL_SECONDS });
}

function verifyToken(token) {
  const payload = jwt.verify(token, config.jwtSecret); // throws if forged or expired
  return Number(payload.sub);
}

module.exports = { register, login, findById, signToken, verifyToken, TOKEN_TTL_SECONDS };
