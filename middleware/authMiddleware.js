const jwt = require("jsonwebtoken");
const asyncHandler = require("express-async-handler");
const connectDB = require("../config/db");

// This middleware runs BEFORE every protected route
// It checks if the user sent a valid JWT token in the request header
// If valid -> attaches user info to req.user and lets the request continue
// If invalid -> sends 401 (Unauthorized) error
const protect = asyncHandler(async (req, res, next) => {
  // the token comes in the header like: "Authorization: Bearer eyJhbGci..."
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer")) {
    res.status(401);
    throw new Error("Not authorized, no token provided");
  }

  // split "Bearer eyJhbGci..." to get just the token part
  const token = authHeader.split(" ")[1];

  try {
    // jwt.verify checks if the token is valid and not expired
    // it returns the data we stored when creating the token (user id and role)
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // even if token is valid, check if user still exists in database
    // (they might have been deleted after the token was issued)
    const pool = await connectDB();
    const [rows] = await pool.query(
      "SELECT id, name, email, role FROM users WHERE id = ?",
      [decoded.id]
    );

    if (rows.length === 0) {
      res.status(401);
      throw new Error("Not authorized, user not found");
    }

    // attach user data to the request object
    // now any controller after this can access req.user.id, req.user.role, etc.
    req.user = rows[0];

    // call next() to pass control to the next middleware or route handler
    next();
  } catch (err) {
    res.status(401);
    throw new Error("Not authorized, token is invalid");
  }
});

module.exports = { protect };
