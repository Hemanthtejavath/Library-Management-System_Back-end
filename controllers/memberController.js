const asyncHandler = require("express-async-handler");
const connectDB = require("../config/db");

function isValidId(id) {
  const num = Number(id);
  return !isNaN(num) && Number.isInteger(num) && num > 0;
}

// GET /api/members - only librarian can see all members
const getAllMembers = asyncHandler(async (req, res) => {
  const pool = await connectDB();

  // only fetch members (not librarians) and don't include passwords
  const [rows] = await pool.query(
    "SELECT id, name, email, role, created_at FROM users WHERE role = 'member' ORDER BY created_at DESC"
  );

  res.json({ success: true, data: rows });
});

// DELETE /api/members/:id - only librarian can delete members
const deleteMember = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!isValidId(id)) {
    res.status(400);
    throw new Error("Invalid member ID");
  }

  const pool = await connectDB();

  // check if the user exists
  const [rows] = await pool.query("SELECT id, role FROM users WHERE id = ?", [id]);

  if (rows.length === 0) {
    res.status(404);
    throw new Error("User not found");
  }

  // safety check - only allow deleting members, not other librarians
  if (rows[0].role !== "member") {
    res.status(400);
    throw new Error("Can only delete members through this endpoint");
  }

  await pool.query("DELETE FROM users WHERE id = ?", [id]);
  // ON DELETE CASCADE in borrows table means their borrow history is also deleted
  res.json({ success: true, message: "Member deleted successfully" });
});

// GET /api/members/me/books - member sees their own borrowed books
const getMyBooks = asyncHandler(async (req, res) => {
  const userId = req.user.id; // req.user is set by protect middleware

  const pool = await connectDB();

  // JOIN borrows with books to get book details along with borrow info
  // this query connects the borrows table with the books table using book_id
  const [rows] = await pool.query(
    `SELECT br.id AS borrowId, bk.id AS bookId, bk.title, bk.author, bk.isbn,
            br.borrowed_at AS borrowedAt, br.returned AS isReturned, br.returned_at AS returnedAt
     FROM borrows br
     JOIN books bk ON br.book_id = bk.id
     WHERE br.user_id = ?
     ORDER BY br.borrowed_at DESC`,
    [userId]
  );

  res.json({ success: true, data: rows });
});

module.exports = { getAllMembers, deleteMember, getMyBooks };
