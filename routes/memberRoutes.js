const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const memberController = require("../controllers/memberController");

// librarian can view and delete members
router.get("/", protect, authorizeRoles("librarian"), memberController.getAllMembers);
router.delete("/:id", protect, authorizeRoles("librarian"), memberController.deleteMember);

// member can see their own borrowed books
router.get("/me/books", protect, authorizeRoles("member"), memberController.getMyBooks);

module.exports = router;
