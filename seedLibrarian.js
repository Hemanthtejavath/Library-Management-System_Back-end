// Run this once to create a librarian account in the database
// Usage: node seedLibrarian.js
// You can change the credentials below before running

const bcrypt = require("bcryptjs");
const dotenv = require("dotenv");
const connectDB = require("./config/db");

dotenv.config();

const LIBRARIAN_NAME = "Head Librarian";
const LIBRARIAN_EMAIL = "librarian@library.com";
const LIBRARIAN_PASSWORD = "admin123";

async function seed() {
  try {
    const pool = await connectDB();

    // check if librarian already exists
    const [existing] = await pool.query(
      "SELECT id FROM users WHERE email = ?",
      [LIBRARIAN_EMAIL]
    );

    if (existing.length > 0) {
      console.log("Librarian already exists with email:", LIBRARIAN_EMAIL);
      process.exit(0);
    }

    const hashedPassword = await bcrypt.hash(LIBRARIAN_PASSWORD, 10);

    const [result] = await pool.query(
      "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
      [LIBRARIAN_NAME, LIBRARIAN_EMAIL, hashedPassword, "librarian"]
    );

    console.log("Librarian account created!");
    console.log("  ID:      ", result.insertId);
    console.log("  Name:    ", LIBRARIAN_NAME);
    console.log("  Email:   ", LIBRARIAN_EMAIL);
    console.log("  Password:", LIBRARIAN_PASSWORD);

    process.exit(0);
  } catch (err) {
    console.error("Seed failed:", err.message);
    process.exit(1);
  }
}

seed();
