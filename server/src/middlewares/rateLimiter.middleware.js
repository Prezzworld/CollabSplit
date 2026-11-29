const {rateLimit} = require("express-rate-limit");

const limiter = (windowMs = 15 * 60 * 1000, limit = 100) => rateLimit({
  windowMs,
  limit,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: "Too many requests, try again after sometime"
  }
})

module.exports = {limiter}