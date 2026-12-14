const express = require('express');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const { z } = require('zod');
const { pool } = require('./db');
const { requireAuth, requireRole, setAuthCookie, clearAuthCookie } = require('./auth');
const { emailSchema, passwordSchema, userInputSchema, storeInputSchema } = require('./validation');

const router = express.Router();
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const publicUser = ({ id, name, email, address, role }) => ({ id, name, email, address, role });
const maxRatingAttachmentBytes = 20 * 1024 * 1024;
const ratingMemoryStorage = {
  _handleFile(req, file, callback) {
    const chunks = [];
    let size = 0;
    let failed = false;
    file.stream.on('data', (chunk) => {
      if (failed) return;
      if ((req.ratingUploadBytes || 0) + chunk.length > maxRatingAttachmentBytes) {
        failed = true;
        const error = new Error('All attachments together must be 20 MB or smaller per rating.');
        error.code = 'RATING_TOTAL_SIZE_LIMIT';
        callback(error);
        return;
      }
      size += chunk.length;
      req.ratingUploadBytes = (req.ratingUploadBytes || 0) + chunk.length;
      chunks.push(chunk);
    });
    file.stream.on('error', (error) => {
      if (!failed) {
        failed = true;
        callback(error);
      }
    });
    file.stream.on('end', () => {
      if (!failed) callback(null, { buffer: Buffer.concat(chunks), size });
    });
  },
  _removeFile(req, file, callback) {
    if (file.buffer) req.ratingUploadBytes = Math.max(0, (req.ratingUploadBytes || 0) - file.buffer.length);
    delete file.buffer;
    callback(null);
  }
};
const ratingUpload = multer({
  storage: ratingMemoryStorage,
  limits: { fileSize: maxRatingAttachmentBytes, files: 10, fields: 2, fieldSize: 2000, parts: 12 }
});
const uuidSchema = z.string().uuid();

function parseRatingUpload(req, res, next) {
  ratingUpload.array('attachments', 10)(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      const message = error.code === 'LIMIT_FILE_SIZE'
        ? 'Each attachment must be 20 MB or smaller.'
        : 'Too many or too-large rating form fields or attachments.';
      return res.status(400).json({ error: message });
    }
    if (error?.code === 'RATING_TOTAL_SIZE_LIMIT') {
      return res.status(400).json({ error: error.message });
    }
    if (error) return next(error);
    next();
  });
}

function detectAttachmentMime(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6))) return 'image/gif';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return 'video/webm';
  if (buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buffer.toString('ascii', 8, 12);
    if (brand === 'qt  ') return 'video/quicktime';
    if (['isom', 'iso2', 'mp41', 'mp42', 'avc1', 'M4V '].includes(brand)) return 'video/mp4';
  }
  if (buffer.length >= 5 && buffer.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

function uploadMetadata(file) {
  return {
    id: file.id,
    name: file.original_name,
    mimeType: file.mime_type,
    sizeBytes: file.size_bytes
  };
}

function parseOrRespond(schema, body, res) {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please check the form and try again.',
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message
      }))
    });
    return null;
  }
  return parsed.data;
}

router.post('/auth/register', asyncRoute(async (req, res) => {
  const input = parseOrRespond(
    userInputSchema.omit({ role: true }),
    { ...req.body, role: 'user' },
    res
  );
  if (!input) return;

  const passwordHash = await bcrypt.hash(input.password, 12);
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash, address, role)
       VALUES ($1, LOWER($2), $3, $4, 'user')
       RETURNING id, name, email, address, role`,
      [input.name, input.email, passwordHash, input.address]
    );
    setAuthCookie(res, rows[0]);
    res.status(201).json({ user: publicUser(rows[0]) });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'An account with this email already exists.' });
    throw error;
  }
}));

router.post('/auth/login', asyncRoute(async (req, res) => {
  const input = parseOrRespond(
    z.object({ email: emailSchema, password: z.string().min(1).max(128) }),
    req.body,
    res
  );
  if (!input) return;

  const { rows } = await pool.query(
    'SELECT id, name, email, address, role, password_hash FROM users WHERE LOWER(email) = LOWER($1)',
    [input.email]
  );
  if (!rows[0] || !(await bcrypt.compare(input.password, rows[0].password_hash))) {
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }
  setAuthCookie(res, rows[0]);
  res.json({ user: publicUser(rows[0]) });
}));

router.post('/auth/logout', (req, res) => {
  clearAuthCookie(res);
  res.status(204).end();
});

router.get('/auth/me', requireAuth, asyncRoute(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id, name, email, address, role FROM users WHERE id = $1',
    [req.auth.sub]
  );
  if (!rows[0]) {
    clearAuthCookie(res);
    return res.status(401).json({ error: 'Your account is no longer available.' });
  }
  res.json({ user: publicUser(rows[0]) });
}));

router.put('/auth/password', requireAuth, asyncRoute(async (req, res) => {
  const input = parseOrRespond(
    z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema }),
    req.body,
    res
  );
  if (!input) return;
  const { rows } = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.auth.sub]);
  if (!rows[0] || !(await bcrypt.compare(input.currentPassword, rows[0].password_hash))) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  const passwordHash = await bcrypt.hash(input.newPassword, 12);
  await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, req.auth.sub]);
  res.json({ message: 'Password updated successfully.' });
}));

router.get('/admin/summary', requireAuth, requireRole('admin'), asyncRoute(async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM users) AS users,
      (SELECT COUNT(*)::int FROM stores) AS stores,
      (SELECT COUNT(*)::int FROM ratings) AS ratings
  `);
  res.json(rows[0]);
}));

router.get('/admin/users', requireAuth, requireRole('admin'), asyncRoute(async (req, res) => {
  const { name = '', email = '', address = '', role = '', sort = 'name', direction = 'asc' } = req.query;
  const sortColumns = { name: 'u.name', email: 'u.email', address: 'u.address', role: 'u.role', createdAt: 'u.created_at' };
  if (!sortColumns[sort]) return res.status(400).json({ error: 'Invalid sort field.' });
  if (!['asc', 'desc'].includes(String(direction).toLowerCase())) return res.status(400).json({ error: 'Invalid sort direction.' });
  const values = [];
  const filters = [];
  for (const [column, value] of [['u.name', name], ['u.email', email], ['u.address', address], ['u.role', role]]) {
    if (value) {
      values.push(`%${String(value).slice(0, 100)}%`);
      filters.push(`${column} ILIKE $${values.length}`);
    }
  }
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.address, u.role,
       CASE WHEN u.role = 'owner' THEN COALESCE((
         SELECT ROUND(AVG(r.rating)::numeric, 2)
         FROM stores s LEFT JOIN ratings r ON r.store_id = s.id
         WHERE s.owner_user_id = u.id
       ), 0) END AS rating
     FROM users u ${filters.length ? `WHERE ${filters.join(' AND ')}` : ''}
     ORDER BY ${sortColumns[sort]} ${String(direction).toUpperCase()}, u.id`,
    values
  );
  res.json({ users: rows });
}));

router.get('/admin/users/:id', requireAuth, requireRole('admin'), asyncRoute(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.address, u.role,
       COALESCE(json_agg(json_build_object(
         'id', s.id, 'name', s.name, 'averageRating', COALESCE(stats.average_rating, 0)
       )) FILTER (WHERE s.id IS NOT NULL), '[]'::json) AS stores
     FROM users u
     LEFT JOIN stores s ON s.owner_user_id = u.id
     LEFT JOIN LATERAL (
       SELECT ROUND(AVG(r.rating)::numeric, 2) AS average_rating
       FROM ratings r WHERE r.store_id = s.id
     ) stats ON TRUE
     WHERE u.id = $1
     GROUP BY u.id`,
    [req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'User not found.' });
  res.json({ user: rows[0] });
}));

router.post('/admin/users', requireAuth, requireRole('admin'), asyncRoute(async (req, res) => {
  const input = parseOrRespond(userInputSchema, req.body, res);
  if (!input) return;
  const passwordHash = await bcrypt.hash(input.password, 12);
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash, address, role)
       VALUES ($1, LOWER($2), $3, $4, $5)
       RETURNING id, name, email, address, role`,
      [input.name, input.email, passwordHash, input.address, input.role]
    );
    res.status(201).json({ user: rows[0] });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'An account with this email already exists.' });
    throw error;
  }
}));

router.get('/admin/stores', requireAuth, requireRole('admin'), asyncRoute(async (req, res) => {
  const { name = '', email = '', address = '', sort = 'name', direction = 'asc' } = req.query;
  const sortColumns = { name: 's.name', email: 's.email', address: 's.address', rating: 'average_rating', createdAt: 's.created_at' };
  if (!sortColumns[sort]) return res.status(400).json({ error: 'Invalid sort field.' });
  if (!['asc', 'desc'].includes(String(direction).toLowerCase())) return res.status(400).json({ error: 'Invalid sort direction.' });
  const values = [];
  const filters = [];
  for (const [column, value] of [['s.name', name], ['s.email', email], ['s.address', address]]) {
    if (value) {
      values.push(`%${String(value).slice(0, 100)}%`);
      filters.push(`${column} ILIKE $${values.length}`);
    }
  }
  const { rows } = await pool.query(
    `SELECT s.id, s.name, s.email, s.address, s.owner_user_id,
       owner.name AS owner_name, COALESCE(ROUND(AVG(r.rating)::numeric, 2), 0) AS average_rating,
       COUNT(r.id)::int AS rating_count
     FROM stores s
     LEFT JOIN users owner ON owner.id = s.owner_user_id
     LEFT JOIN ratings r ON r.store_id = s.id
     ${filters.length ? `WHERE ${filters.join(' AND ')}` : ''}
     GROUP BY s.id, owner.name
     ORDER BY ${sortColumns[sort]} ${String(direction).toUpperCase()}, s.id`,
    values
  );
  const owners = await pool.query("SELECT id, name FROM users WHERE role = 'owner' ORDER BY name");
  res.json({ stores: rows, owners: owners.rows });
}));

router.post('/admin/stores', requireAuth, requireRole('admin'), asyncRoute(async (req, res) => {
  const input = parseOrRespond(storeInputSchema, req.body, res);
  if (!input) return;
  if (input.ownerUserId) {
    const owner = await pool.query("SELECT id FROM users WHERE id = $1 AND role = 'owner'", [input.ownerUserId]);
    if (!owner.rows[0]) return res.status(400).json({ error: 'Choose a valid Store Owner.' });
  }
  const { rows } = await pool.query(
    `INSERT INTO stores (name, email, address, owner_user_id)
     VALUES ($1, LOWER($2), $3, $4)
     RETURNING id, name, email, address, owner_user_id`,
    [input.name, input.email, input.address, input.ownerUserId || null]
  );
  res.status(201).json({ store: rows[0] });
}));

router.put('/admin/stores/:id/owner', requireAuth, requireRole('admin'), asyncRoute(async (req, res) => {
  const storeId = z.string().uuid().safeParse(req.params.id);
  if (!storeId.success) return res.status(400).json({ error: 'Invalid store ID.' });

  const input = parseOrRespond(
    z.object({ ownerUserId: z.string().uuid().nullable() }),
    req.body,
    res
  );
  if (!input) return;

  if (input.ownerUserId) {
    const owner = await pool.query("SELECT id FROM users WHERE id = $1 AND role = 'owner'", [input.ownerUserId]);
    if (!owner.rows[0]) return res.status(400).json({ error: 'Choose a valid Store Owner.' });
  }

  const updated = await pool.query(
    'UPDATE stores SET owner_user_id = $1 WHERE id = $2 RETURNING id',
    [input.ownerUserId, storeId.data]
  );
  if (!updated.rows[0]) return res.status(404).json({ error: 'Store not found.' });

  const { rows } = await pool.query(
    `SELECT s.id, s.name, s.email, s.address, s.owner_user_id,
       owner.name AS owner_name,
       COALESCE(ROUND(AVG(r.rating)::numeric, 2), 0) AS average_rating,
       COUNT(r.id)::int AS rating_count
     FROM stores s
     LEFT JOIN users owner ON owner.id = s.owner_user_id
     LEFT JOIN ratings r ON r.store_id = s.id
     WHERE s.id = $1
     GROUP BY s.id, owner.name`,
    [storeId.data]
  );
  res.json({ store: rows[0] });
}));

router.get('/stores', requireAuth, requireRole('user'), asyncRoute(async (req, res) => {
  const { search = '' } = req.query;
  const term = `%${String(search).slice(0, 100)}%`;
  const { rows } = await pool.query(
    `SELECT s.id, s.name, s.address, s.email,
       COALESCE((
         SELECT ROUND(AVG(r.rating)::numeric, 2)
         FROM ratings r WHERE r.store_id = s.id
       ), 0) AS average_rating,
       (SELECT COUNT(*)::int FROM ratings r WHERE r.store_id = s.id) AS rating_count,
       own_rating.rating AS user_rating,
       own_rating.id AS user_rating_id,
       COALESCE(own_rating.comment, '') AS user_comment,
       COALESCE((
         SELECT json_agg(json_build_object(
           'id', m.id, 'body', m.body, 'senderName', sender.name,
           'senderRole', CASE WHEN m.sender_user_id = own_rating.user_id THEN 'user' ELSE 'owner' END,
           'createdAt', m.created_at
         ) ORDER BY m.created_at, m.id)
         FROM rating_messages m
         JOIN users sender ON sender.id = m.sender_user_id
         WHERE m.rating_id = own_rating.id
       ), '[]'::json) AS user_messages,
       COALESCE((
         SELECT json_agg(json_build_object(
           'id', a.id, 'name', a.original_name, 'mimeType', a.mime_type, 'sizeBytes', a.size_bytes
         ) ORDER BY a.created_at)
         FROM rating_attachments a
         WHERE a.rating_id = own_rating.id
       ), '[]'::json) AS user_attachments,
       COALESCE((
         SELECT SUM(a.size_bytes)
         FROM rating_attachments a
         WHERE a.rating_id = own_rating.id
       ), 0)::int AS user_attachments_bytes
     FROM stores s
     LEFT JOIN ratings own_rating ON own_rating.store_id = s.id AND own_rating.user_id = $1
     WHERE s.name ILIKE $2 OR s.address ILIKE $2
     ORDER BY s.name`,
    [req.auth.sub, search ? term : '%%']
  );
  res.json({ stores: rows });
}));

router.put('/stores/:id/rating', requireAuth, requireRole('user'), parseRatingUpload, asyncRoute(async (req, res) => {
  const input = parseOrRespond(
    z.object({
      rating: z.coerce.number().int().min(1).max(5),
      comment: z.string().trim().max(2000).default('')
    }),
    req.body,
    res
  );
  if (!input) return;
  const storeId = uuidSchema.safeParse(req.params.id);
  if (!storeId.success) return res.status(400).json({ error: 'Invalid store ID.' });

  const files = req.files || [];
  const fileTypes = files.map((file) => detectAttachmentMime(file.buffer));
  if (fileTypes.some((mimeType) => !mimeType)) {
    return res.status(400).json({ error: 'Attachments must be valid images, videos, or PDFs.' });
  }
  const uploadedBytes = files.reduce((total, file) => total + file.size, 0);
  if (uploadedBytes > maxRatingAttachmentBytes) {
    return res.status(400).json({ error: 'All attachments together must be 20 MB or smaller per rating.' });
  }

  const client = await pool.connect();
  let transactionOpen = false;
  try {
    await client.query('BEGIN');
    transactionOpen = true;
    const { rows } = await client.query(
      `INSERT INTO ratings (store_id, user_id, rating, comment)
       SELECT id, $2, $3, $4 FROM stores WHERE id = $1
       ON CONFLICT (store_id, user_id)
       DO UPDATE SET rating = EXCLUDED.rating,
         comment = CASE WHEN EXCLUDED.comment = '' THEN ratings.comment ELSE EXCLUDED.comment END,
         updated_at = NOW()
       RETURNING id, rating, comment, updated_at`,
      [storeId.data, req.auth.sub, input.rating, input.comment]
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      transactionOpen = false;
      return res.status(404).json({ error: 'Store not found.' });
    }

    const existing = await client.query(
      'SELECT COALESCE(SUM(size_bytes), 0)::int AS total_bytes FROM rating_attachments WHERE rating_id = $1',
      [rows[0].id]
    );
    if (Number(existing.rows[0].total_bytes) + uploadedBytes > maxRatingAttachmentBytes) {
      await client.query('ROLLBACK');
      transactionOpen = false;
      return res.status(400).json({ error: 'All attachments together must be 20 MB or smaller per rating. Remove an existing attachment first.' });
    }

    const attachments = [];
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      const originalName = Array.from(file.originalname || 'attachment').slice(0, 255).join('');
      const result = await client.query(
        `INSERT INTO rating_attachments (rating_id, original_name, mime_type, size_bytes, data)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, original_name, mime_type, size_bytes`,
        [rows[0].id, originalName || 'attachment', fileTypes[index], file.size, file.buffer]
      );
      attachments.push(uploadMetadata(result.rows[0]));
    }
    await client.query('COMMIT');
    transactionOpen = false;
    res.json({ rating: rows[0], attachments });
  } catch (error) {
    if (transactionOpen) await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

router.delete('/stores/:storeId/rating/attachments/:attachmentId', requireAuth, requireRole('user'), asyncRoute(async (req, res) => {
  const storeId = uuidSchema.safeParse(req.params.storeId);
  const attachmentId = uuidSchema.safeParse(req.params.attachmentId);
  if (!storeId.success || !attachmentId.success) return res.status(400).json({ error: 'Invalid store or attachment ID.' });

  const { rows } = await pool.query(
    `DELETE FROM rating_attachments a
     USING ratings r
     WHERE a.rating_id = r.id AND a.id = $1 AND r.store_id = $2 AND r.user_id = $3
     RETURNING a.id`,
    [attachmentId.data, storeId.data, req.auth.sub]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Attachment not found.' });
  res.status(204).end();
}));

router.get('/ratings/attachments/:attachmentId', requireAuth, requireRole('admin', 'user', 'owner'), asyncRoute(async (req, res) => {
  const attachmentId = uuidSchema.safeParse(req.params.attachmentId);
  if (!attachmentId.success) return res.status(400).json({ error: 'Invalid attachment ID.' });

  const { rows } = await pool.query(
    `SELECT a.original_name, a.mime_type, a.data
     FROM rating_attachments a
     JOIN ratings r ON r.id = a.rating_id
     JOIN stores s ON s.id = r.store_id
     WHERE a.id = $1
       AND (
         $2 = 'admin'
         OR ($2 = 'user' AND r.user_id = $3)
         OR ($2 = 'owner' AND s.owner_user_id = $3)
       )`,
    [attachmentId.data, req.auth.role, req.auth.sub]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Attachment not found.' });

  const encodedName = encodeURIComponent(rows[0].original_name)
    .replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  res.set('Content-Type', rows[0].mime_type);
  res.set('Content-Disposition', `inline; filename*=UTF-8''${encodedName}`);
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'private, no-store');
  res.send(rows[0].data);
}));

router.post('/ratings/:ratingId/messages', requireAuth, requireRole('user', 'owner'), asyncRoute(async (req, res) => {
  const ratingId = uuidSchema.safeParse(req.params.ratingId);
  if (!ratingId.success) return res.status(400).json({ error: 'Invalid rating ID.' });

  const input = parseOrRespond(z.object({ body: z.string().trim().min(1).max(2000) }), req.body, res);
  if (!input) return;

  const inserted = await pool.query(
    `INSERT INTO rating_messages (rating_id, sender_user_id, body)
     SELECT r.id, $2, $3
     FROM ratings r
     JOIN stores s ON s.id = r.store_id
     WHERE r.id = $1
       AND (
         ($4 = 'user' AND r.user_id = $2)
         OR ($4 = 'owner' AND s.owner_user_id = $2)
       )
     RETURNING id`,
    [ratingId.data, req.auth.sub, input.body, req.auth.role]
  );
  if (!inserted.rows[0]) return res.status(404).json({ error: 'Rating conversation not found.' });

  const { rows } = await pool.query(
    `SELECT m.id, m.body, m.created_at, u.name AS sender_name,
       $2::text AS sender_role
     FROM rating_messages m
     JOIN users u ON u.id = m.sender_user_id
     WHERE m.id = $1`,
    [inserted.rows[0].id, req.auth.role]
  );
  res.status(201).json({
    message: {
      id: rows[0].id,
      body: rows[0].body,
      senderName: rows[0].sender_name,
      senderRole: rows[0].sender_role,
      createdAt: rows[0].created_at
    }
  });
}));

router.get('/ratings/:ratingId/messages', requireAuth, requireRole('user', 'owner'), asyncRoute(async (req, res) => {
  const ratingId = uuidSchema.safeParse(req.params.ratingId);
  if (!ratingId.success) return res.status(400).json({ error: 'Invalid rating ID.' });

  const access = await pool.query(
    `SELECT r.id
     FROM ratings r
     JOIN stores s ON s.id = r.store_id
     WHERE r.id = $1
       AND (
         ($2 = 'user' AND r.user_id = $3)
         OR ($2 = 'owner' AND s.owner_user_id = $3)
       )`,
    [ratingId.data, req.auth.role, req.auth.sub]
  );
  if (!access.rows[0]) return res.status(404).json({ error: 'Rating conversation not found.' });

  const { rows } = await pool.query(
    `SELECT m.id, m.body, u.name AS sender_name,
       CASE WHEN m.sender_user_id = r.user_id THEN 'user' ELSE 'owner' END AS sender_role,
       m.created_at
     FROM rating_messages m
     JOIN users u ON u.id = m.sender_user_id
     JOIN ratings r ON r.id = m.rating_id
     WHERE m.rating_id = $1
     ORDER BY m.created_at, m.id`,
    [ratingId.data]
  );
  res.json({
    messages: rows.map((row) => ({
      id: row.id,
      body: row.body,
      senderName: row.sender_name,
      senderRole: row.sender_role,
      createdAt: row.created_at
    }))
  });
}));

router.get('/owner/dashboard', requireAuth, requireRole('owner'), asyncRoute(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT s.id, s.name, s.address,
       COALESCE((
         SELECT ROUND(AVG(r.rating)::numeric, 2)
         FROM ratings r WHERE r.store_id = s.id
       ), 0) AS average_rating,
       (SELECT COUNT(*)::int FROM ratings r WHERE r.store_id = s.id) AS rating_count,
       COALESCE((
         SELECT json_agg(json_build_object(
           'ratingId', r.id, 'userName', u.name, 'rating', r.rating, 'comment', r.comment,
           'updatedAt', r.updated_at, 'messages', COALESCE((
             SELECT json_agg(json_build_object(
               'id', m.id, 'body', m.body, 'senderName', sender.name,
               'senderRole', CASE WHEN m.sender_user_id = r.user_id THEN 'user' ELSE 'owner' END,
               'createdAt', m.created_at
             ) ORDER BY m.created_at, m.id)
             FROM rating_messages m
             JOIN users sender ON sender.id = m.sender_user_id
             WHERE m.rating_id = r.id
           ), '[]'::json), 'attachments', COALESCE((
             SELECT json_agg(json_build_object(
               'id', a.id, 'name', a.original_name, 'mimeType', a.mime_type, 'sizeBytes', a.size_bytes
             ) ORDER BY a.created_at)
             FROM rating_attachments a
             WHERE a.rating_id = r.id
           ), '[]'::json)
         ) ORDER BY r.updated_at DESC)
         FROM ratings r
         JOIN users u ON u.id = r.user_id
         WHERE r.store_id = s.id
       ), '[]'::json) AS submissions
     FROM stores s
     WHERE s.owner_user_id = $1
     ORDER BY s.name`,
    [req.auth.sub]
  );
  res.json({ stores: rows });
}));

module.exports = router;
