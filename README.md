<p align="center">
  <img src="./assets/logo.svg" alt="VisionUpscale AI Logo — Free Open-Source Topaz Video AI Alternative" width="680" />
</p>

# VisionUpscale AI — Free Open-Source Alternative to Topaz Video AI (4K/8K 60fps)

[![Live Web App](https://img.shields.io/badge/Live%20Web%20Enhancer-vision--upscale--web.vercel.app-3b82f6?style=for-the-badge)](https://vision-upscale-web.vercel.app)
[![Free Edition](https://img.shields.io/badge/WebGL2%20Edition-100%25%20Free%20%26%20Local-10b981?style=for-the-badge)](https://vision-upscale-web.vercel.app)
[![Organization](https://img.shields.io/badge/Social%20AI%20Tools-Open%20Source%20Suite-8b5cf6?style=for-the-badge)](https://github.com/social-ai-tools)

**VisionUpscale AI** is a fast, hardware-accelerated, **privacy-first open-source alternative to Topaz Video AI** — built for creators, video editors, reels producers, and social media teams who want crisp **1080p / 4K / 8K** video enhancement **without cloud uploads or heavy monthly subscriptions**.

---

## Real Before & After Quality Comparison (160p Input vs 4K Upscaled Output)

> Zero fake color-filters — real micro-texture & edge recovery comparing compressed low-res frames against **VisionUpscale AI 4K** restoration:

### Skin, Iris & Fine Hair Recovery (160p → 4K)
![Before 160p vs After 4K Portrait Eye Restoration](./assets/showcase-eye-4k.png)

### Low-Light Neon Typography & Edge Sharpening (160p → 4K)
![Before 160p vs After 4K Urban Neon Restoration](./assets/showcase-city-4k.png)

👉 **Test it live on your own video in seconds (Free WebGL2 GPU Demo):** **[vision-upscale-web.vercel.app](https://vision-upscale-web.vercel.app)**

---

## Why VisionUpscale AI?

| Capability | VisionUpscale Free (Web Edition) | VisionUpscale Pro (Desktop Studio) |
| :--- | :--- | :--- |
| **Max Resolution** | **1080p Full HD** / Source | **4K UHD & 8K UHD** |
| **Motion / Frame Rate** | Original FPS | **60 FPS & 120 FPS Smooth Interpolation** |
| **Enhancement Engines** | **WebGL2 Clean Studio** (CAS + Denoise) | **Cinema 4K Look · Proteus Texture Recovery · Iris Low-Light · Real-ESRGAN AI** |
| **Hardware Acceleration** | Browser GPU (`WebGL2 + MediaRecorder`) | **Apple Silicon VideoToolbox (`M1`–`M5`) · NVIDIA NVENC · Real-ESRGAN** |
| **Privacy Guarantee** | **100% On-Device** (Zero Server Upload) | **100% Offline Local Processing** |
| **Pricing & Access** | **Free Forever (Open Source)** | **Consultation-First + Email License Key (`VUPRO`) — Pay After Satisfaction** |

---

## Live Browser WebGL2 Features (Included Open Source in `vercel-web/`)

- **Zero-Install GPU Pipeline:** Real-time GLSL Contrast-Adaptive Sharpening (`CAS`), Texture Recovery, Bilateral Noise Cleanup, and Before/After Split Comparison directly inside Chrome/Safari/Edge.
- **Instant Local Export:** Records and exports directly in your browser using `WebGL2 + MediaRecorder` — your footage never leaves your computer.
- **Showcase Comparison Engine:** Interactive real HD before/after comparison canvases (`/api/demo-image`) demonstrating 160p-to-4K clarity without artificial color shifts.
- **Consultation-First Pro Licensing:** Visitors who want the compiled **4K/8K 60fps/120fps Desktop Studio** submit an email consultation request directly from the app (`/api/request-access`) — **no upfront payment**, verified manually before issuing a cryptographically signed `VUPRO` license key (`/api/verify`).

---

## Run the Free Web Edition Locally

```bash
git clone https://github.com/social-ai-tools/vision-upscale-ai.git
cd vision-upscale-ai/vercel-web
npx serve .
```

Or deploy `vercel-web/` directly to Vercel (configure `VISION_LICENSE_SECRET` in Vercel Environment Variables if you also issue Pro `VUPRO` keys).

---

## Open-Core Security & Architecture

To protect Pro licensing integrity while keeping the browser WebGL2 tool transparent and free:
- **Public Open Source (`social-ai-tools/vision-upscale-ai`):** WebGL2 GPU frontend (`vercel-web/`), documentation, consultation endpoint, and cryptographic license verifier (`api/verify.js`, reading `VISION_LICENSE_SECRET` strictly from server environment variables).
- **Private Commercial Core (`vision-upscale-pro`, private):** Local Desktop Pro 4K/8K/Real-ESRGAN native app source code and key-generation tooling stay strictly private and are never exposed in public repositories.

---

## Request Pro Desktop Access (For Creators & Studios)

Need **4K / 8K UHD, 60/120 FPS, Apple Silicon / NVIDIA GPU batch exports, and Proteus/Iris/Real-ESRGAN engines**?
1. Try the free live WebGL2 enhancer first at **[vision-upscale-web.vercel.app](https://vision-upscale-web.vercel.app)**.
2. Click **Unlock Pro -> Request Consultation** and enter your official email.
3. Receive your tailored build & `VUPRO` license key by email — verify performance on your own hardware before payment via **UPI or Card**.

Built by **[Social AI Tools](https://github.com/social-ai-tools)** · Released under [MIT License](LICENSE).
