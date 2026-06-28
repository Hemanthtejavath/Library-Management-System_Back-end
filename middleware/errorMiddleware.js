// runs when someone hits a URL that doesn't match any of our routes
function notFound(req, res, next) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

// catches all errors thrown anywhere in our controllers
// Express knows this is an error handler because it has 4 parameters (err, req, res, next)
// normal middleware has only 3 (req, res, next)
function errorHandler(err, req, res, next) {
  console.error("Error:", err.message);

  // if we already set a status code (like 400, 401, etc.), use it
  // otherwise default to 500 (Internal Server Error)
  const statusCode = res.statusCode !== 200 ? res.statusCode : 500;
  res.status(statusCode).json({
    success: false,
    message: err.message || "Internal Server Error",
  });
}

module.exports = { notFound, errorHandler };
