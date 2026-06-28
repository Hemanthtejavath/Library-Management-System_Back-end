// This middleware checks if the logged-in user has the right role
// It runs AFTER the protect middleware (which sets req.user)
// Usage in routes: authorizeRoles('librarian') or authorizeRoles('member')
function authorizeRoles(...allowedRoles) {
  // ...allowedRoles is a rest parameter - it collects all arguments into an array
  // so authorizeRoles('librarian', 'member') gives allowedRoles = ['librarian', 'member']
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      // 403 = Forbidden (you're logged in but don't have permission)
      // this is different from 401 which means "not logged in at all"
      return res.status(403).json({
        success: false,
        message: "Forbidden: you don't have permission to do this",
      });
    }
    next(); // user has the right role, let them through
  };
}

module.exports = { authorizeRoles };
