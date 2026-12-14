require('../src/config');
const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');
const bcrypt = require('bcryptjs');
const { pool } = require('../src/db');
const { passwordSchema, nameSchema, emailSchema } = require('../src/validation');

async function seedAdmin() {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    const name = (await rl.question('Admin name (20-60 characters): ')).trim();
    const email = (await rl.question('Admin email: ')).trim().toLowerCase();
    const password = await rl.question('Admin password (8-16 characters, uppercase + special character): ');
    nameSchema.parse(name);
    emailSchema.parse(email);
    passwordSchema.parse(password);

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'admin')
       RETURNING id, name, email`,
      [name, email, passwordHash]
    );
    console.log(`Administrator created: ${result.rows[0].email}`);
  } finally {
    rl.close();
  }
}

seedAdmin()
  .catch((error) => {
    console.error('Could not create administrator:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
