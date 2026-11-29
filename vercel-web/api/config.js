module.exports = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    product: "VisionUpscale Pro",
    author: "Deepak Sharma",
    priceLabel: process.env.PRO_PRICE_LABEL || "$29 One-Time / ₹999",
    checkoutUrl: (process.env.PRO_CHECKOUT_URL || "").trim(),
    licenseServerReady: Boolean(process.env.VISION_LICENSE_SECRET),
    providers: {
      gumroad: Boolean(process.env.GUMROAD_PRODUCT_ID),
      lemonSqueezy: Boolean(process.env.LEMONSQUEEZY_API_KEY),
      webhookNotifier: Boolean(process.env.NOTIFY_WEBHOOK_URL),
    },
  });
};
