const express = require("express");
const router = express.Router();
const { getPayableLink } = require("../controllers/public.controller");
const { initializePayment } = require("../controllers/payment.controller");
const {limiter} = require("../middlewares/rateLimiter.middleware");
const windowMs = 15 * 60 * 1000;
const limit = 20

router.get("/:token", getPayableLink);
router.post("/:token/initialize", limiter(windowMs, limit), initializePayment);
// router.get("/:token/complete", (req, res) => {
//   res.json({
//     success: true,
//     message: "Payment received. You'll get a confirmation shortly.",
//   });
// });

module.exports = router;
