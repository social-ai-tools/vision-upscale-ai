const SOURCES = {
  eye: "https://images.pexels.com/photos/17423809/pexels-photo-17423809/free-photo-of-close-up-of-woman-eye-painted.jpeg?auto=compress&cs=tinysrgb&w=960",
  city: "https://images.pexels.com/photos/3678857/pexels-photo-3678857.jpeg?auto=compress&cs=tinysrgb&w=960",
  portrait: "https://images.pexels.com/photos/3405547/pexels-photo-3405547.jpeg?auto=compress&cs=tinysrgb&w=960",
};

module.exports = async (req, res) => {
  const id = String((req.query && req.query.id) || "eye").toLowerCase();
  const targetUrl = SOURCES[id] || SOURCES.eye;

  try {
    const upstream = await fetch(targetUrl, {
      headers: { "User-Agent": "VisionUpscaleStudio/1.0" },
    });
    if (!upstream.ok) {
      return res.status(502).json({ error: `Upstream returned ${upstream.status}` });
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=86400");
    return res.status(200).send(buf);
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Failed to fetch demo media" });
  }
};
