const asyncHandler = require("express-async-handler"); // catches async errors automatically
const bcrypt = require("bcryptjs");   // for hashing passwords
const jwt = require("jsonwebtoken");   // for creating login tokens
const connectDB = require("../config/db");

// checks if email has a basic valid format (something@something.something)
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// creates a JWT token that contains the user's id and role
// this token is sent to the client and they send it back with every request
function generateToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role }, // this data is stored inside the token
    process.env.JWT_SECRET,           // secret key to sign the token
    { expiresIn: "7d" }              // token expires after 7 days
  );
}

// POST /api/auth/register
// anyone can call this, but they can ONLY register as a member
// librarian accounts are created using the seed script or directly in DB
const register = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;

  // check all required fields are present
  if (!name || !email || !password) {
    res.status(400);
    throw new Error("Name, email, and password are required");
  }

  if (typeof name !== "string" || name.trim().length < 2) {
    res.status(400);
    throw new Error("Name must be at least 2 characters");
  }

  if (!isValidEmail(email)) {
    res.status(400);
    throw new Error("Invalid email format");
  }

  if (password.length < 6) {
    res.status(400);
    throw new Error("Password must be at least 6 characters");
  }

  // block anyone trying to register as librarian through the API
  if (role && role !== "member") {
    res.status(400);
    throw new Error("Users can only register as member");
  }

  const pool = await connectDB();

  // check if someone already registered with this email
  const [existing] = await pool.query("SELECT id FROM users WHERE email = ?", [email]);
  if (existing.length > 0) {
    res.status(409); // 409 = Conflict (resource already exists)
    throw new Error("Email is already registered");
  }

  // hash the password before saving
  // bcrypt.hash(password, 10) -> 10 is the salt rounds (how many times it scrambles)
  // this way even if someone hacks the database, they can't see real passwords
  const hashedPassword = await bcrypt.hash(password, 10);

  const [result] = await pool.query(
    "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
    [name.trim(), email.toLowerCase(), hashedPassword, "member"]
  );
  // we use ? placeholders to prevent SQL injection attacks
  // email.toLowerCase() so "John@Gmail.com" and "john@gmail.com" are treated as same

  res.status(201).json({
    success: true,
    message: "Registration successful",
    data: {
      id: result.insertId, // MySQL gives us the auto-generated id
      name: name.trim(),
      email: email.toLowerCase(),
      role: "member",
    },
    // notice we NEVER send back the password
  });
});

// POST /api/auth/login
// both members and librarians can login
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400);
    throw new Error("Email and password are required");
  }

  const pool = await connectDB();
  const [rows] = await pool.query(
    "SELECT id, name, email, password, role FROM users WHERE email = ?",
    [email.toLowerCase()]
  );

  const user = rows[0];

  // we use the SAME error message for "email not found" and "wrong password"
  // this is a security practice - attackers can't tell if an email exists or not
  if (!user) {
    res.status(401); // 401 = Unauthorized
    throw new Error("Invalid email or password");
  }

  // bcrypt.compare checks if the plain password matches the stored hash
  // it does this by hashing the input and comparing with the stored hash
  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    res.status(401);
    throw new Error("Invalid email or password");
  }

  // create a token and send it back
  // the client will store this token and send it with every future request
  const token = generateToken(user);

  res.json({
    success: true,
    message: "Login successful",
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

module.exports = { register, login };
