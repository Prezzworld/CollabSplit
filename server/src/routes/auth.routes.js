const express = require("express");
const router = express.Router();
const {
  signup,
  login,
  getCurrentUser,
} = require("../controllers/auth.controller");
const { authenticate } = require("../middlewares/auth.middleware");
const {limiter} = require("../middlewares/rateLimiter.middleware");
const windowMs = 15 * 60 * 1000;
const limit = 10;

router.post("/signup", limiter(windowMs, limit), signup);
router.post("/login", limiter(windowMs, limit), login);
router.get("/me", authenticate, getCurrentUser);

module.exports = router;