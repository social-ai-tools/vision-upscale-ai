const crypto = require("crypto");

function b64urlEncode(buf) {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function issueSignedKey(email, plan, secret) {
  const payload = {
    plan: plan || "pro",
    email: String(email || "customer@visionupscale.pro").trim(),
    id: crypto.randomBytes(5).toString("hex").toUpperCase(),
    issued: Math.floor(Date.now() / 1000),
  };
  const payloadB64 = b64urlEncode(Buffer.from(JSON.stringify(payload), "utf8"));
  const sigB64 = b64urlEncode(
    crypto.createHmac("sha256", secret).update(payloadB64, "ascii").digest().subarray(0, 16)
  );
  return { licenseKey: `VUPRO.${payloadB64}.${sigB64}`, payload };
}

function verifyWebhookAuth(req, rawBody) {
  const webhookSecret = (process.env.PAYMENT_WEBHOOK_SECRET || "").trim();
  if (!webhookSecret) return false;

  const rzpSig = req.headers["x-razorpay-signature"];
  if (rzpSig) {
    const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(rzpSig)));
  }
  const authHeader = req.headers["x-webhook-secret"] || "";
  return Boolean(authHeader) && authHeader === webhookSecret;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const secret = (process.env.VISION_LICENSE_SECRET || "").trim();
  if (!secret) {
    return res.status(503).json({ ok: false, error: "VISION_LICENSE_SECRET not configured" });
  }

  const rawBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
  if (!verifyWebhookAuth(req, rawBody)) {
    return res.status(401).json({ ok: false, error: "Unauthorized webhook request (configure PAYMENT_WEBHOOK_SECRET)" });
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const email =
    body.email ||
    body?.payload?.payment?.entity?.email ||
    body?.data?.object?.customer_details?.email ||
    "";

  if (!email) {
    return res.status(400).json({ ok: false, error: "Customer email missing in webhook payload" });
  }

  const { licenseKey, payload } = issueSignedKey(email, "pro", secret);

  let notified = false;
  const notifyUrl = (process.env.NOTIFY_WEBHOOK_URL || "").trim();
  if (notifyUrl) {
    try {
      await fetch(notifyUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: `New VisionUpscale Pro Sale! Buyer: ${email} | Key ID: ${payload.id}`,
          text: `New VisionUpscale Pro Sale! Buyer: ${email} | Key ID: ${payload.id}`,
          buyer_email: email,
          key_id: payload.id,
        }),
      });
      notified = true;
    } catch {
      notified = false;
    }
  }

  return res.status(200).json({
    ok: true,
    email,
    key_id: payload.id,
    license_key: licenseKey,
    notified,
  });
};
