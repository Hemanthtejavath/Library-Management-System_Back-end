const mysql = require("mysql2/promise"); // using promise version so we can use async/await

let pool; // store the connection pool globally so we don't create a new one every time

async function connectDB() {
  // if we already have a pool, just return it (no need to reconnect)
  if (pool) return pool;

  const dbName = process.env.DB_NAME || "lms";

  // these are the settings to connect to MySQL
  const config = {
    host: process.env.DB_HOST || "localhost",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    port: process.env.DB_PORT ? parseInt(process.env.DB_PORT, 10) : 3306,
    waitForConnections: true, // if all connections are busy, new requests wait instead of failing
    connectionLimit: 10,      // max 10 connections at the same time
    queueLimit: 0,            // unlimited queue (no request gets rejected)
  };

  try {
    // createPool gives us a pool of reusable connections (faster than opening a new one each time)
    pool = mysql.createPool({ ...config, database: dbName });

    // test if we can actually connect to the database
    const conn = await pool.getConnection();
    conn.release(); // release it back to the pool so others can use it

    // create tables if they don't exist yet
    await createTables(pool);
    console.log("MySQL connected - database:", dbName);
    return pool;
  } catch (err) {
    // if the database itself doesn't exist yet, we create it automatically
    if (err && err.code === "ER_BAD_DB_ERROR") {
      console.log(`Database "${dbName}" not found, creating it...`);

      // first connect WITHOUT a database name, just to run CREATE DATABASE
      const tmpConn = await mysql.createConnection(config);
      await tmpConn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
      await tmpConn.end(); // close this temporary connection

      // now connect again WITH the newly created database
      pool = mysql.createPool({ ...config, database: dbName });
      const conn = await pool.getConnection();
      conn.release();

      await createTables(pool);
      console.log(`Database "${dbName}" created and connected`);
      return pool;
    }

    throw err; // if it's some other error, let it crash so we can see what went wrong
  }
}

// This function creates all the tables our app needs
// "IF NOT EXISTS" means it won't break if tables are already there
async function createTables(pool) {

  // USERS TABLE
  // Stores both librarians and members in one table
  // We use ENUM for role so only 'librarian' or 'member' are allowed (no typos)
  // Password is stored as a bcrypt hash, not plain text (that's why VARCHAR 255)
  // Email is UNIQUE so no two users can register with the same email
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id         INT PRIMARY KEY AUTO_INCREMENT,
      name       VARCHAR(255) NOT NULL,
      email      VARCHAR(255) NOT NULL UNIQUE,
      password   VARCHAR(255) NOT NULL,
      role       ENUM('librarian', 'member') NOT NULL DEFAULT 'member',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB;
  `);

  // BOOKS TABLE
  // quantity = total number of copies the library owns
  // availableQuantity = how many are currently available (not borrowed)
  // When someone borrows a book, availableQuantity goes down by 1
  // When they return it, availableQuantity goes back up by 1
  // ISBN is UNIQUE because no two different books should have the same ISBN
  await pool.query(`
    CREATE TABLE IF NOT EXISTS books (
      id                INT PRIMARY KEY AUTO_INCREMENT,
      title             VARCHAR(255) NOT NULL,
      author            VARCHAR(255) NOT NULL,
      isbn              VARCHAR(100) NOT NULL UNIQUE,
      category          VARCHAR(255) NOT NULL,
      quantity          INT NOT NULL DEFAULT 0,
      availableQuantity INT NOT NULL DEFAULT 0,
      created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB;
  `);

  // BORROWS TABLE
  // This is a junction/relationship table - it connects users and books
  // Each row means "this user borrowed this book at this time"
  // returned = 0 means the book is still with the user
  // returned = 1 means the user gave it back
  // returned_at is NULL until the book is returned, then it gets a timestamp
  //
  // FOREIGN KEY means:
  //   user_id MUST match an existing id in the users table
  //   book_id MUST match an existing id in the books table
  // ON DELETE CASCADE means:
  //   if we delete a user, all their borrow records are automatically deleted too
  //   if we delete a book, all borrow records for that book are deleted too
  await pool.query(`
    CREATE TABLE IF NOT EXISTS borrows (
      id          INT PRIMARY KEY AUTO_INCREMENT,
      user_id     INT NOT NULL,
      book_id     INT NOT NULL,
      borrowed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      returned_at TIMESTAMP NULL DEFAULT NULL,
      returned    TINYINT(1) DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);
}

module.exports = connectDB;
