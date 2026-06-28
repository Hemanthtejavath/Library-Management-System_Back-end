const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const bookController = require("../controllers/bookController");

// every route here needs a valid token (protect middleware)
// some routes also check the user's role (authorizeRoles middleware)

// both librarian and member can view books
router.get("/", protect, bookController.getAllBooks);
router.get("/:id", protect, bookController.getBookById);

// only librarian can add, update, delete books
router.post("/", protect, authorizeRoles("librarian"), bookController.addBook);
router.put("/:id", protect, authorizeRoles("librarian"), bookController.updateBook);
router.delete("/:id", protect, authorizeRoles("librarian"), bookController.deleteBook);

// only member can borrow and return books
router.post("/:id/borrow", protect, authorizeRoles("member"), bookController.borrowBook);
router.post("/:id/return", protect, authorizeRoles("member"), bookController.returnBook);

module.exports = router;
