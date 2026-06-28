# Library Management System - REST API

A backend API for managing a library built with Node.js, Express, and MySQL. It has role-based authentication using JWT - there are two roles: **Librarian** and **Member**.

Librarians can manage books and members. Members can browse books, borrow them, and return them.

## Tech Stack

- Node.js + Express.js
- MySQL
- JWT for authentication
- bcrypt for password hashing

## Project Structure

```
LMS/
├── config/
│   └── db.js                 # database connection and table setup
├── controllers/
│   ├── authController.js     # register and login
│   ├── bookController.js     # book CRUD + borrow/return
│   └── memberController.js   # member list, delete, my books
├── middleware/
│   ├── authMiddleware.js     # JWT verification
│   ├── roleMiddleware.js     # role-based access
│   └── errorMiddleware.js    # error handling
├── routes/
│   ├── authRoutes.js
│   ├── bookRoutes.js
│   └── memberRoutes.js
├── .env.example
├── .gitignore
├── package.json
├── seedLibrarian.js          # creates a librarian account
├── server.js
└── README.md
```

## How to Run

### 1. Install dependencies

```bash
npm install
```

### 2. Set up environment variables

Copy `.env.example` to `.env` and fill in your MySQL credentials:

```
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=lms
JWT_SECRET=some_secret_key
```

### 3. Start the server

```bash
npm run dev
```

The server automatically creates the database and tables if they don't exist.

### 4. Create a librarian account

```bash
npm run seed
```

This creates a librarian with email `librarian@library.com` and password `admin123`. You can change these in `seedLibrarian.js` before running.

## Database Design

Three tables: `users`, `books`, `borrows`

**users** - stores both librarians and members

| Column     | Type         | Notes         |
|------------|--------------|---------------|
| id         | INT (PK)     | auto increment |
| name       | VARCHAR(255) |               |
| email      | VARCHAR(255) | unique        |
| password   | VARCHAR(255) | bcrypt hashed |
| role       | ENUM         | 'librarian' or 'member' |
| created_at | TIMESTAMP    |               |

**books** - library inventory

| Column            | Type         | Notes         |
|-------------------|--------------|---------------|
| id                | INT (PK)     | auto increment |
| title             | VARCHAR(255) |               |
| author            | VARCHAR(255) |               |
| isbn              | VARCHAR(100) | unique        |
| category          | VARCHAR(255) |               |
| quantity          | INT          | total copies  |
| availableQuantity | INT          | available now |
| created_at        | TIMESTAMP    |               |

**borrows** - tracks who borrowed what

| Column      | Type      | Notes                     |
|-------------|-----------|---------------------------|
| id          | INT (PK)  | auto increment            |
| user_id     | INT (FK)  | references users(id)      |
| book_id     | INT (FK)  | references books(id)      |
| borrowed_at | TIMESTAMP |                           |
| returned_at | TIMESTAMP | null until returned       |
| returned    | TINYINT   | 0 = borrowed, 1 = returned |

Both foreign keys have `ON DELETE CASCADE`.

## API Endpoints

Base URL: `http://localhost:3000`

Protected routes need this header:
```
Authorization: Bearer <your_token>
```

### Authentication (Public)

| Method | Endpoint            | Description      |
|--------|---------------------|------------------|
| POST   | /api/auth/register  | Register as member |
| POST   | /api/auth/login     | Login, get token |

**Register body:**
```json
{
  "name": "Rohith Kumar",
  "email": "rohith@markanthony.com",
  "password": "password123",
  "role": "member"
}
```

**Login body:**
```json
{
  "email": "rohith@markanthony.com",
  "password": "password123"
}
```

### Books - Librarian Only

| Method | Endpoint        | Description |
|--------|-----------------|-------------|
| POST   | /api/books      | Add a book  |
| PUT    | /api/books/:id  | Update book |
| DELETE | /api/books/:id  | Delete book |

**Add book body:**
```json
{
  "title": "The Great Gatsby",
  "author": "F. Scott Fitzgerald",
  "isbn": "978-0743273565",
  "category": "Fiction",
  "quantity": 5
}
```

### Books - Both Roles

| Method | Endpoint       | Description           |
|--------|----------------|-----------------------|
| GET    | /api/books     | Get all books         |
| GET    | /api/books/:id | Get single book       |

**Query parameters for GET /api/books:**
- `?search=gatsby` - search by title or author
- `?category=Fiction` - filter by category
- `?page=1&limit=10` - pagination

### Borrow/Return - Member Only

| Method | Endpoint               | Description         |
|--------|------------------------|---------------------|
| POST   | /api/books/:id/borrow  | Borrow a book       |
| POST   | /api/books/:id/return  | Return a book       |
| GET    | /api/members/me/books  | My borrowed books   |

### Members - Librarian Only

| Method | Endpoint          | Description     |
|--------|-------------------|-----------------|
| GET    | /api/members      | List all members|
| DELETE | /api/members/:id  | Delete a member |

## Validation Rules

- Email must be valid format
- Password must be at least 6 characters
- All book fields are required when adding
- Quantity cannot be negative
- IDs must be valid positive numbers
- Duplicate emails and ISBNs are rejected

## Authorization Rules

- Members cannot add, update, or delete books
- Members cannot view or delete other members
- Librarians cannot borrow or return books
- Only members can register through the API
- Librarians are created via the seed script or directly in the database

## Error Response Format

All errors return this format:
```json
{
  "success": false,
  "message": "Description of the error"
}
```

| Status | Meaning              |
|--------|----------------------|
| 400    | Bad request          |
| 401    | Not authenticated    |
| 403    | Not authorized       |
| 404    | Not found            |
| 409    | Conflict (duplicate) |
| 500    | Server error         |

## Bonus Features

- Pagination on book listing (`?page=1&limit=10`)
- Search books by title or author (`?search=keyword`)
- Filter books by category (`?category=Fiction`)

## Testing

Use Postman or Thunder Client:

1. Register a member via `POST /api/auth/register`
2. Login via `POST /api/auth/login` and save the token
3. Login as librarian with `librarian@library.com` / `admin123`
4. Use librarian token for book management
5. Use member token for borrow/return
