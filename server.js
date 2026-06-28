const express = require("express");
const dotenv = require("dotenv");

// load .env file so we can use process.env.PORT, process.env.DB_PASSWORD, etc.
dotenv.config();

const app = express();

// this lets us read JSON data from request body (req.body)
// without this, req.body would be undefined
app.use(express.json());

const PORT = process.env.PORT || 3000;
const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const bookRoutes = require("./routes/bookRoutes");
const memberRoutes = require("./routes/memberRoutes");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");

const start = async () => {
  try {
    // connect to MySQL first (this also creates tables if needed)
    await connectDB();

    // simple health check - just to verify the API is alive
    app.get("/", (req, res) => {
      res.json({ success: true, message: "LMS API is running" });
    });

    // mount route handlers
    // any request starting with /api/auth goes to authRoutes
    // any request starting with /api/books goes to bookRoutes
    // any request starting with /api/members goes to memberRoutes
    app.use("/api/auth", authRoutes);
    app.use("/api/books", bookRoutes);
    app.use("/api/members", memberRoutes);

    // these go AFTER all routes
    // notFound catches any URL that doesn't match our routes
    // errorHandler catches any errors thrown in our controllers
    app.use(notFound);
    app.use(errorHandler);

    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("Failed to start server:", err.message);
    process.exit(1); // exit with error code
  }
};

start();
