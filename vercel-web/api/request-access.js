const crypto = require("crypto");

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim();
    const notes = String(body.notes || "").trim().slice(0, 800);
    const tier = String(body.tier || "Unknown").trim().slice(0, 80);
    const gpu = String(body.gpu || "WebGL2").trim().slice(0, 140);

    if (!name || !email || !email.includes("@")) {
      return res.status(400).json({ ok: false, error: "Please enter your name and a valid email address." });
    }

    const requestId = "REQ-" + crypto.randomBytes(4).toString("hex").toUpperCase();
    const record = {
      request_id: requestId,
      name,
      email,
      tier,
      gpu,
      notes,
      timestamp: new Date().toISOString(),
    };

    // Always log inquiry cleanly so it appears in Vercel Runtime Logs
    console.log("VISIONUPSCALE_PRO_REQUEST", JSON.stringify(record));

    let notified = false;
    const notifyUrl = (process.env.NOTIFY_WEBHOOK_URL || "").trim();
    if (notifyUrl) {
      try {
        await fetch(notifyUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: `New Consultation Request (${requestId})\nName: ${name}\nEmail: ${email}\nHardware: ${tier} (${gpu})\nNotes: ${notes || "-"}`,
            text: `New Consultation Request (${requestId}) - ${name} <${email}> | ${tier} (${gpu})`,
            ...record,
          }),
        });
        notified = true;
      } catch {
        notified = false;
      }
    }

    const resendKey = (process.env.RESEND_API_KEY || "").trim();
    const ownerEmail = (process.env.OWNER_EMAIL || "").trim();
    if (resendKey && ownerEmail) {
      try {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL || "VisionUpscale <onboarding@resend.dev>",
            to: [ownerEmail],
            reply_to: email,
            subject: `[VisionUpscale Pro] Consultation Request ${requestId} from ${name}`,
            text: `Request ID: ${requestId}\nName: ${name}\nEmail: ${email}\nTier: ${tier}\nGPU: ${gpu}\nNotes: ${notes || "-"}`,
          }),
        });
        notified = true;
      } catch {
        // Keep inquiry succeeded even if optional mail relay failed
      }
    }

    return res.status(200).json({
      ok: true,
      request_id: requestId,
      notified,
      message: "Request received! Deepak Sharma will review your setup and reach out via official email before any payment.",
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Could not submit request" });
  }
};
