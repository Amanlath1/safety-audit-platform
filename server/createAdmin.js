const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

// database connection
const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: 5432,
});

const createAdmin = async () => {
  const client = await pool.connect();
  
  try {
    // --- CONFIGURATION ---
    const USERNAME = 'admin_user';
    const PASSWORD = 'secret123'; // Change this to your desired password
    const ROLE = 'Admin';
    // ---------------------

    console.log(`Creating user: ${USERNAME}...`);

    // 1. Check if user already exists
    const checkUser = await client.query("SELECT * FROM users WHERE username = $1", [USERNAME]);
    if (checkUser.rows.length > 0) {
      console.log(`⚠️ User '${USERNAME}' already exists.`);
      return;
    }

    // 2. Hash the password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(PASSWORD, saltRounds);

    // 3. Insert into DB
    await client.query(
      "INSERT INTO users (username, password_hash, role) VALUES ($1, $2, $3)",
      [USERNAME, hashedPassword, ROLE]
    );

    console.log(`✅ Success! Admin user created.`);
    console.log(`Username: ${USERNAME}`);
    console.log(`Password: ${PASSWORD}`);

  } catch (err) {
    console.error("❌ Error creating admin:", err.message);
  } finally {
    client.release();
    pool.end(); // Close the pool to exit the script
  }
};

createAdmin();
