const crypto = require("crypto");

function b64urlDecode(str) {
  const pad = "=".repeat((4 - (str.length % 4)) % 4);
  return Buffer.from(str.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64");
}

function b64urlEncode(buf) {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function verifySignedKey(licenseKey, secret) {
  const parts = String(licenseKey || "").trim().split(".");
  if (parts.length !== 3 || parts[0] !== "VUPRO") {
    return { valid: false, error: "Invalid key format" };
  }
  const [prefix, payloadB64, sigB64] = parts;
  if (!prefix || !payloadB64 || !sigB64) {
    return { valid: false, error: "Malformed license key" };
  }
  let payload;
  try {
    payload = JSON.parse(b64urlDecode(payloadB64).toString("utf8"));
  } catch {
    return { valid: false, error: "Corrupted license payload" };
  }
  const expectedSig = b64urlEncode(
    crypto.createHmac("sha256", secret).update(payloadB64, "ascii").digest().subarray(0, 16)
  );
  const a = Buffer.from(expectedSig, "ascii");
  const b = Buffer.from(sigB64, "ascii");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, error: "Invalid license signature" };
  }
  return {
    valid: true,
    plan: payload.plan || "pro",
    email: payload.email || "",
    key_id: payload.id || "",
    issued: payload.issued || 0,
    provider: "vision_hmac",
  };
}

async function verifyGumroad(productId, key) {
  const body = new URLSearchParams({ product_id: productId, license_key: key });
  const resp = await fetch("https://api.gumroad.com/v2/licenses/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await resp.json();
  if (data && data.success && !data.purchase?.refunded && !data.purchase?.chargebacked) {
    return {
      valid: true,
      plan: "pro",
      email: data.purchase?.email || "",
      key_id: data.purchase?.sale_id || "",
      provider: "gumroad",
    };
  }
  return { valid: false, error: data?.message || "Gumroad key invalid" };
}

async function verifyLemonSqueezy(apiKey, key) {
  const resp = await fetch("https://api.lemonsqueezy.com/v1/licenses/validate", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ license_key: key }),
  });
  const data = await resp.json();
  if (data && data.valid) {
    return {
      valid: true,
      plan: "pro",
      email: data.meta?.customer_email || "",
      key_id: String(data.license_key?.id || ""),
      provider: "lemonsqueezy",
    };
  }
  return { valid: false, error: data?.error || "Lemon Squeezy key invalid" };
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ valid: false, error: "Method not allowed" });
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const key = String(body.license_key || "").trim();
    if (!key) {
      return res.status(400).json({ valid: false, error: "license_key is required" });
    }

    if (key.startsWith("VUPRO.")) {
      const secret = (process.env.VISION_LICENSE_SECRET || "").trim();
      if (!secret) {
        return res.status(503).json({ valid: false, error: "License server secret not configured" });
      }
      const result = verifySignedKey(key, secret);
      return res.status(result.valid ? 200 : 401).json(result);
    }

    if (process.env.GUMROAD_PRODUCT_ID) {
      const result = await verifyGumroad(process.env.GUMROAD_PRODUCT_ID, key);
      return res.status(result.valid ? 200 : 401).json(result);
    }

    if (process.env.LEMONSQUEEZY_API_KEY) {
      const result = await verifyLemonSqueezy(process.env.LEMONSQUEEZY_API_KEY, key);
      return res.status(result.valid ? 200 : 401).json(result);
    }

    return res.status(401).json({ valid: false, error: "Unrecognized license key format" });
  } catch (err) {
    return res.status(500).json({ valid: false, error: err?.message || "Verification failed" });
  }
};
