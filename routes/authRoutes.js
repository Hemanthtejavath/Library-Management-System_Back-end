const express = require("express");
const router = express.Router();
const { register, login } = require("../controllers/authController");

// these routes are public - no login needed
router.post("/register", register);
router.post("/login", login);

module.exports = router;
