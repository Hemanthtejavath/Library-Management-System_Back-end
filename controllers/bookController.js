const asyncHandler = require("express-async-handler");
const connectDB = require("../config/db");

// validates book data when creating or updating a book
function validateBookFields(body, isUpdate = false) {
  const { title, author, isbn, category, quantity } = body;

  // when creating a new book, all fields are required
  // when updating, only the fields that are sent will be updated
  if (!isUpdate) {
    if (!title || !author || !isbn || !category) {
      return "title, author, isbn, and category are all required";
    }
    if (quantity == null) {
      return "quantity is required";
    }
  }

  // if quantity is provided, make sure it's a valid non-negative number
  if (quantity != null) {
    const qty = Number(quantity);
    if (isNaN(qty) || !Number.isInteger(qty) || qty < 0) {
      return "quantity must be a non-negative integer";
    }
  }

  return null; // null means no errors
}

// checks if an id is a valid positive integer (used for URL params like /books/3)
function isValidId(id) {
  const num = Number(id);
  return !isNaN(num) && Number.isInteger(num) && num > 0;
}

// POST /api/books - only librarian can add books
const addBook = asyncHandler(async (req, res) => {
  const error = validateBookFields(req.body, false);
  if (error) {
    res.status(400);
    throw new Error(error);
  }

  const { title, author, isbn, category, quantity } = req.body;
  const qty = parseInt(quantity, 10);
  const pool = await connectDB();

  // ISBN should be unique - two different books can't have the same ISBN
  const [existing] = await pool.query("SELECT id FROM books WHERE isbn = ?", [isbn]);
  if (existing.length > 0) {
    res.status(409);
    throw new Error("A book with this ISBN already exists");
  }

  // when a book is first added, all copies are available
  // so availableQuantity starts equal to quantity
  const [result] = await pool.query(
    `INSERT INTO books (title, author, isbn, category, quantity, availableQuantity)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [title.trim(), author.trim(), isbn.trim(), category.trim(), qty, qty]
  );

  res.status(201).json({
    success: true,
    message: "Book added successfully",
    data: {
      id: result.insertId,
      title: title.trim(),
      author: author.trim(),
      isbn: isbn.trim(),
      category: category.trim(),
      quantity: qty,
      availableQuantity: qty,
    },
  });
});

// GET /api/books - both librarian and member can view books
// supports search, filter by category, and pagination (bonus features)
const getAllBooks = asyncHandler(async (req, res) => {
  const pool = await connectDB();

  // we build the SQL query dynamically based on what query params the user sends
  let query = "SELECT * FROM books";
  let countQuery = "SELECT COUNT(*) as total FROM books";
  const conditions = [];
  const params = [];

  // if user sends ?search=hobbit, search in both title and author
  // LIKE with % means "contains this text anywhere"
  if (req.query.search) {
    conditions.push("(title LIKE ? OR author LIKE ?)");
    const term = `%${req.query.search}%`;
    params.push(term, term);
  }

  // if user sends ?category=Fiction, filter by exact category
  if (req.query.category) {
    conditions.push("category = ?");
    params.push(req.query.category);
  }

  // add WHERE clause if we have any conditions
  if (conditions.length > 0) {
    const where = " WHERE " + conditions.join(" AND ");
    query += where;
    countQuery += where;
  }

  // get total count (needed for pagination info)
  const [countRows] = await pool.query(countQuery, params);
  const total = countRows[0].total;

  // pagination: ?page=2&limit=5 means "show page 2 with 5 books per page"
  // OFFSET = how many rows to skip
  // example: page 2 with limit 5 -> skip first 5 rows, show next 5
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 10));
  const offset = (page - 1) * limit;

  query += " ORDER BY created_at DESC LIMIT ? OFFSET ?";
  const [rows] = await pool.query(query, [...params, limit, offset]);

  res.json({
    success: true,
    data: rows,
    pagination: {
      total,                              // total books matching the query
      page,                               // current page number
      limit,                              // items per page
      totalPages: Math.ceil(total / limit), // total number of pages
    },
  });
});

// GET /api/books/:id - get a single book by its id
const getBookById = asyncHandler(async (req, res) => {
  const { id } = req.params; // req.params.id comes from the URL like /books/3

  if (!isValidId(id)) {
    res.status(400);
    throw new Error("Invalid book ID");
  }

  const pool = await connectDB();
  const [rows] = await pool.query("SELECT * FROM books WHERE id = ?", [id]);

  if (rows.length === 0) {
    res.status(404); // 404 = Not Found
    throw new Error("Book not found");
  }

  res.json({ success: true, data: rows[0] });
});

// PUT /api/books/:id - only librarian can update a book
const updateBook = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!isValidId(id)) {
    res.status(400);
    throw new Error("Invalid book ID");
  }

  const error = validateBookFields(req.body, true); // true = this is an update
  if (error) {
    res.status(400);
    throw new Error(error);
  }

  const pool = await connectDB();
  const [rows] = await pool.query("SELECT * FROM books WHERE id = ?", [id]);

  if (rows.length === 0) {
    res.status(404);
    throw new Error("Book not found");
  }

  const book = rows[0]; // the current book data from database
  const { title, author, isbn, category, quantity } = req.body;

  // if quantity changes, we need to adjust availableQuantity proportionally
  // example: book had quantity=5, available=3 (2 are borrowed)
  //   if we update quantity to 8, diff = 8-5 = 3
  //   new available = 3 + 3 = 6 (still 2 borrowed, but 6 available now)
  const newQuantity = quantity != null ? parseInt(quantity, 10) : book.quantity;
  const diff = newQuantity - book.quantity;
  const newAvailable = Math.max(0, book.availableQuantity + diff);

  // if ISBN is being changed, make sure the new ISBN isn't used by another book
  if (isbn && isbn !== book.isbn) {
    const [conflict] = await pool.query(
      "SELECT id FROM books WHERE isbn = ? AND id != ?",
      [isbn, id]
    );
    if (conflict.length > 0) {
      res.status(409);
      throw new Error("Another book with this ISBN already exists");
    }
  }

  // update the book - use provided values, or keep the old ones if not provided
  await pool.query(
    `UPDATE books SET title = ?, author = ?, isbn = ?, category = ?,
     quantity = ?, availableQuantity = ? WHERE id = ?`,
    [
      title || book.title,       // if title not provided, keep old title
      author || book.author,
      isbn || book.isbn,
      category || book.category,
      newQuantity,
      newAvailable,
      id,
    ]
  );

  res.json({ success: true, message: "Book updated successfully" });
});

// DELETE /api/books/:id - only librarian can delete books
const deleteBook = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!isValidId(id)) {
    res.status(400);
    throw new Error("Invalid book ID");
  }

  const pool = await connectDB();

  // check if book exists first, so we can return a proper error
  const [rows] = await pool.query("SELECT id FROM books WHERE id = ?", [id]);
  if (rows.length === 0) {
    res.status(404);
    throw new Error("Book not found");
  }

  await pool.query("DELETE FROM books WHERE id = ?", [id]);
  // note: because of ON DELETE CASCADE in our borrows table,
  // all borrow records for this book are automatically deleted too
  res.json({ success: true, message: "Book deleted successfully" });
});

// POST /api/books/:id/borrow - only member can borrow books
const borrowBook = asyncHandler(async (req, res) => {
  const bookId = req.params.id;
  const userId = req.user.id; // req.user was set by the protect middleware

  if (!isValidId(bookId)) {
    res.status(400);
    throw new Error("Invalid book ID");
  }

  const pool = await connectDB();

  // check if book exists
  const [books] = await pool.query("SELECT * FROM books WHERE id = ?", [bookId]);
  if (books.length === 0) {
    res.status(404);
    throw new Error("Book not found");
  }

  // check if there are copies available
  if (books[0].availableQuantity <= 0) {
    res.status(400);
    throw new Error("Book is currently unavailable");
  }

  // check if user already has this book borrowed and hasn't returned it yet
  // returned = 0 means the borrow is still active
  const [activeBorrow] = await pool.query(
    "SELECT id FROM borrows WHERE user_id = ? AND book_id = ? AND returned = 0",
    [userId, bookId]
  );

  if (activeBorrow.length > 0) {
    res.status(400);
    throw new Error("You have already borrowed this book. Return it first.");
  }

  // create a new borrow record
  await pool.query(
    "INSERT INTO borrows (user_id, book_id) VALUES (?, ?)",
    [userId, bookId]
  );

  // decrease available copies by 1
  await pool.query(
    "UPDATE books SET availableQuantity = availableQuantity - 1 WHERE id = ?",
    [bookId]
  );

  res.json({ success: true, message: "Book borrowed successfully" });
});

// POST /api/books/:id/return - only member can return books
const returnBook = asyncHandler(async (req, res) => {
  const bookId = req.params.id;
  const userId = req.user.id;

  if (!isValidId(bookId)) {
    res.status(400);
    throw new Error("Invalid book ID");
  }

  const pool = await connectDB();

  // find the active borrow record for this user and book
  const [rows] = await pool.query(
    "SELECT id FROM borrows WHERE user_id = ? AND book_id = ? AND returned = 0",
    [userId, bookId]
  );

  if (rows.length === 0) {
    res.status(400);
    throw new Error("You have not borrowed this book");
  }

  // mark the borrow as returned and set the return timestamp
  await pool.query(
    "UPDATE borrows SET returned = 1, returned_at = NOW() WHERE id = ?",
    [rows[0].id]
  );

  // increase available copies by 1
  await pool.query(
    "UPDATE books SET availableQuantity = availableQuantity + 1 WHERE id = ?",
    [bookId]
  );

  res.json({ success: true, message: "Book returned successfully" });
});

module.exports = {
  addBook,
  getAllBooks,
  getBookById,
  updateBook,
  deleteBook,
  borrowBook,
  returnBook,
};
