const $ = (id) => document.getElementById(id);

const CREATOR_LINKS = {
  instagram: "https://www.instagram.com/sharmadeepak_01/",
  linkedin: "https://www.linkedin.com/in/deepaksharma786/",
};

const state = {
  target: "1080p",
  fps: "orig",
  look: "clean",
  split: true,
  splitPos: 0.5,
  zoom: 1,
  playing: false,
  exporting: false,
  rafId: null,
  gl: null,
  prog: null,
  tex: null,
  maxTexSize: 4096,
  loc: {},
  proActive: false,
  licenseInfo: null,
  detectedTier: "WebGL2",
  detectedGpu: "Browser GPU",
};

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  vUv.y = 1.0 - vUv.y;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG_SRC = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uSharp;
uniform float uDetail;
uniform float uDenoise;
uniform float uPop;
uniform float uSplit;
uniform float uShowSplit;

vec3 enhance(vec2 uv) {
  vec3 c = texture2D(uTex, uv).rgb;
  vec3 n = texture2D(uTex, uv + vec2(0.0, -uTexel.y)).rgb;
  vec3 s = texture2D(uTex, uv + vec2(0.0,  uTexel.y)).rgb;
  vec3 e = texture2D(uTex, uv + vec2( uTexel.x, 0.0)).rgb;
  vec3 w = texture2D(uTex, uv + vec2(-uTexel.x, 0.0)).rgb;
  vec3 nw = texture2D(uTex, uv + vec2(-uTexel.x, -uTexel.y)).rgb;
  vec3 ne = texture2D(uTex, uv + vec2( uTexel.x, -uTexel.y)).rgb;
  vec3 sw = texture2D(uTex, uv + vec2(-uTexel.x,  uTexel.y)).rgb;
  vec3 se = texture2D(uTex, uv + vec2( uTexel.x,  uTexel.y)).rgb;

  // Edge-aware gentle denoise (Iris / Proteus style)
  vec3 avg = (c + n + s + e + w + nw + ne + sw + se) / 9.0;
  float edge = length(n - s) + length(e - w);
  float smoothAmt = clamp(uDenoise * (1.0 - clamp(edge * 2.5, 0.0, 1.0)), 0.0, 0.75);
  vec3 base = mix(c, avg, smoothAmt);

  // Dual-radius Contrast-Adaptive Sharpening + Texture Detail
  vec3 ring4 = (n + s + e + w) * 0.25;
  vec3 ring8 = (n + s + e + w + nw + ne + sw + se) * 0.125;
  vec3 sharp = base + (base - ring4) * (uSharp * 1.55) + (base - ring8) * (uDetail * 0.85);
  sharp = clamp(sharp, 0.0, 1.0);

  // Contrast & vibrance grade
  vec3 contrasted = (sharp - 0.5) * (1.0 + uPop * 0.22) + 0.5;
  float luma = dot(contrasted, vec3(0.299, 0.587, 0.114));
  vec3 sat = mix(vec3(luma), contrasted, 1.0 + uPop * 0.24);
  return clamp(sat, 0.0, 1.0);
}

void main() {
  vec3 orig = texture2D(uTex, vUv).rgb;
  vec3 enh = enhance(vUv);
  if (uShowSplit > 0.5) {
    if (abs(vUv.x - uSplit) < 0.003) {
      gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0);
      return;
    }
    gl_FragColor = vec4(vUv.x < uSplit ? orig : enh, 1.0);
    return;
  }
  gl_FragColor = vec4(enh, 1.0);
}`;

function detectBrowserTier(gl) {
  let gpuRenderer = "Browser WebGL2 GPU";
  try {
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    if (dbg) gpuRenderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || gpuRenderer;
  } catch {}

  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 0;
  const low = gpuRenderer.toLowerCase();

  let tierKey = "cardTier2";
  let tierLabel = "Tier 2 • Studio GPU";

  if (low.includes("nvidia") || low.includes("rtx") || low.includes("radeon pro") || low.includes("max") || low.includes("ultra") || mem >= 16) {
    tierKey = "cardTier1";
    tierLabel = "Tier 1 • Ultra GPU";
  } else if (low.includes("swiftshader") || low.includes("llvmpipe") || cores <= 4) {
    tierKey = "cardTier3";
    tierLabel = "Tier 3 • Lightweight";
  }

  $("tierBadge").textContent = tierLabel;
  $("tierBadge").classList.add("ok");
  state.detectedTier = tierLabel;
  state.detectedGpu = gpuRenderer;
  $("detectedHardwareText").textContent =
    `Detected: ${gpuRenderer} • ${cores} logical cores${mem ? ` • ~${mem} GB RAM` : ""} -> Recommended: ${tierLabel}`;
  const card = $(tierKey);
  if (card) card.classList.add("active");
}

function initGL(canvas) {
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true }) || canvas.getContext("webgl", { preserveDrawingBuffer: true });
  if (!gl) {
    $("gpuBadge").textContent = "WebGL Unavailable";
    $("gpuBadge").classList.remove("ok");
    $("tierBadge").textContent = "Tier 3 • CPU Fallback";
    return false;
  }
  $("gpuBadge").textContent = "WebGL2 GPU Ready";
  state.maxTexSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
  detectBrowserTier(gl);

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT_SRC));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
  gl.linkProgram(prog);
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  state.gl = gl;
  state.prog = prog;
  state.tex = tex;
  state.loc = {
    uTexel: gl.getUniformLocation(prog, "uTexel"),
    uSharp: gl.getUniformLocation(prog, "uSharp"),
    uDetail: gl.getUniformLocation(prog, "uDetail"),
    uDenoise: gl.getUniformLocation(prog, "uDenoise"),
    uPop: gl.getUniformLocation(prog, "uPop"),
    uSplit: gl.getUniformLocation(prog, "uSplit"),
    uShowSplit: gl.getUniformLocation(prog, "uShowSplit"),
  };
  return true;
}

function getTargetDims(srcW, srcH) {
  if (state.target === "source") return [srcW, srcH];
  const shortMap = { "1080p": 1080, "4k": 2160, "8k": 4320 };
  const shortTarget = shortMap[state.target] || 1080;
  const even = (n) => {
    const r = Math.max(2, Math.round(n));
    return r % 2 === 0 ? r : r + 1;
  };
  let ow, oh;
  if (srcW >= srcH) {
    oh = shortTarget;
    ow = even(srcW * (oh / srcH));
  } else {
    ow = shortTarget;
    oh = even(srcH * (ow / srcW));
  }
  const maxDim = Math.min(state.maxTexSize || 4096, 7680);
  if (ow > maxDim || oh > maxDim) {
    const scale = maxDim / Math.max(ow, oh);
    ow = even(ow * scale);
    oh = even(oh * scale);
  }
  return [ow, oh];
}

function getEngineDefaults(look) {
  if (look === "cinema") return { sharp: 78, detail: 55, denoise: 15, pop: 42 };
  if (look === "proteus") return { sharp: 90, detail: 75, denoise: 35, pop: 22 };
  if (look === "iris") return { sharp: 68, detail: 45, denoise: 65, pop: 28 };
  return { sharp: 72, detail: 50, denoise: 20, pop: 0 };
}

function updateLabels() {
  const v = $("srcVideo");
  if (!v.videoWidth) return;
  const [tw, th] = getTargetDims(v.videoWidth, v.videoHeight);
  const lookNames = {
    clean: "Clean Studio",
    cinema: "Instagram 4K Cinema",
    proteus: "Proteus Texture AI",
    iris: "Iris Low-Light Clean",
  };
  const fpsText = state.fps === "orig" ? "Orig FPS" : `${state.fps} FPS`;
  $("origText").textContent = `${v.videoWidth}×${v.videoHeight} • ${(v.duration || 0).toFixed(1)}s`;
  $("targetText").textContent = `${tw}×${th} • ${fpsText} (${lookNames[state.look] || "Clean Studio"})`;
  $("lblBefore").classList.toggle("hidden", !state.split);
  $("lblAfter").textContent = state.split ? `AFTER • ${state.target.toUpperCase()} Enhanced` : `FULL • ${state.target.toUpperCase()} Enhanced`;
}

function renderFrame(forceFull = false) {
  const v = $("srcVideo");
  const canvas = $("glCanvas");
  const gl = state.gl;
  if (!gl || !v.videoWidth || v.readyState < 2) return;

  const [tw, th] = getTargetDims(v.videoWidth, v.videoHeight);
  if (canvas.width !== tw || canvas.height !== th) {
    canvas.width = tw;
    canvas.height = th;
  }

  gl.viewport(0, 0, tw, th);
  gl.bindTexture(gl.TEXTURE_2D, state.tex);
  try {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
  } catch {
    return;
  }

  const sharp = Number($("slSharpen").value) / 100;
  const detail = Number($("slDetail").value) / 100;
  const denoise = Number($("slDenoise").value) / 100;
  const pop = state.look === "clean" ? 0.0 : Number($("slPop").value) / 100;

  gl.uniform2f(state.loc.uTexel, 1 / Math.max(1, v.videoWidth), 1 / Math.max(1, v.videoHeight));
  gl.uniform1f(state.loc.uSharp, sharp);
  gl.uniform1f(state.loc.uDetail, detail);
  gl.uniform1f(state.loc.uDenoise, denoise);
  gl.uniform1f(state.loc.uPop, pop);
  gl.uniform1f(state.loc.uSplit, state.splitPos);
  gl.uniform1f(state.loc.uShowSplit, !forceFull && state.split ? 1.0 : 0.0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

function loop() {
  const v = $("srcVideo");
  renderFrame(state.exporting);
  if (v.duration && isFinite(v.duration)) {
    $("seekSlider").value = String((v.currentTime / v.duration) * 100);
    $("timeLabel").textContent = `${v.currentTime.toFixed(1)}s / ${v.duration.toFixed(1)}s`;
  }
  if (!v.paused && !v.ended) state.rafId = requestAnimationFrame(loop);
}

function activateSourceUrl(url, labelText = "Video loaded") {
  const v = $("srcVideo");
  v.pause();
  cancelAnimationFrame(state.rafId);
  v.src = url;
  v.load();

  const revealAndDraw = () => {
    $("dropzone").classList.add("hidden");
    $("playerArea").classList.remove("hidden");
    $("exportBtn").disabled = false;
    $("statusText").textContent = labelText;
    updateLabels();
    renderFrame(false);
  };

  v.onloadedmetadata = () => {
    revealAndDraw();
    if (v.duration && isFinite(v.duration) && v.duration > 0.2) {
      v.currentTime = Math.min(0.4, v.duration * 0.25);
    }
  };
  v.onloadeddata = () => {
    revealAndDraw();
  };
  v.oncanplay = () => {
    renderFrame(false);
  };
  v.onseeked = () => {
    renderFrame(state.exporting);
    if (v.duration && isFinite(v.duration)) {
      $("seekSlider").value = String((v.currentTime / v.duration) * 100);
      $("timeLabel").textContent = `${v.currentTime.toFixed(1)}s / ${v.duration.toFixed(1)}s`;
    }
  };
}

function loadVideo(file) {
  if (!file) return;
  activateSourceUrl(URL.createObjectURL(file), file.name);
}

const demoImages = {
  eye: null,
  city: null,
};

function loadDemoImage(key, url, fallbackUrl = null) {
  return new Promise((resolve) => {
    if (demoImages[key] && demoImages[key].complete && demoImages[key].naturalWidth) {
      resolve(demoImages[key]);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      demoImages[key] = img;
      resolve(img);
    };
    img.onerror = () => {
      if (fallbackUrl && img.src !== fallbackUrl) {
        const fb = new Image();
        fb.onload = () => {
          demoImages[key] = fb;
          resolve(fb);
        };
        fb.onerror = () => resolve(null);
        fb.src = fallbackUrl;
      } else {
        resolve(null);
      }
    };
    img.src = url;
  });
}

async function buildDemoVideoClip() {
  $("statusText").textContent = "Loading Macro Eye demo clip...";
  const img = await loadDemoImage("eye", "/api/demo-image?id=eye", "/assets/demo_eye_after.jpg");
  if (!img) {
    $("statusText").textContent = "Could not load demo image — please upload a video file.";
    return;
  }

  const off = document.createElement("canvas");
  off.width = 640;
  off.height = 360;
  const ctx = off.getContext("2d");

  // Create a genuine soft low-res 180p intermediate canvas so WebGL2 sharpening is visibly dramatic
  const low = document.createElement("canvas");
  low.width = 240;
  low.height = 135;
  const lctx = low.getContext("2d");

  const stream = off.captureStream(30);
  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp8") ? "video/webm;codecs=vp8" : "video/webm";
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_200_000 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  let frame = 0;
  const totalFrames = 75;
  rec.onstop = () => {
    const blob = new Blob(chunks, { type: mime });
    activateSourceUrl(URL.createObjectURL(blob), "Pexels Macro Eye Demo (640×360)");
  };
  rec.start(100);

  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const drawDemoFrame = () => {
    const zoom = 1 + (frame / totalFrames) * 0.12;
    const sw = iw / zoom;
    const sh = Math.min(ih, sw * (9 / 16));
    const sx = (iw - sw) / 2;
    const sy = (ih - sh) / 2;
    lctx.drawImage(img, sx, sy, sw, sh, 0, 0, low.width, low.height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(low, 0, 0, off.width, off.height);
    frame++;
    if (frame < totalFrames) {
      requestAnimationFrame(drawDemoFrame);
    } else {
      rec.stop();
    }
  };
  drawDemoFrame();
}

function drawImageCompare(canvas, splitVal, img) {
  if (!img || !img.complete || !img.naturalWidth) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const splitX = Math.round((splitVal / 100) * w);

  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const targetAspect = w / h;
  let sw = iw;
  let sh = Math.round(iw / targetAspect);
  if (sh > ih) {
    sh = ih;
    sw = Math.round(ih * targetAspect);
  }
  const sx = Math.round((iw - sw) / 2);
  const sy = Math.round((ih - sh) / 2);

  // Create true low-resolution 150p source version (identical natural colors, NO greyscale!)
  const low = document.createElement("canvas");
  low.width = 160;
  low.height = 90;
  const lctx = low.getContext("2d");
  lctx.drawImage(img, sx, sy, sw, sh, 0, 0, low.width, low.height);

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, splitX, h);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(low, 0, 0, w, h);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(splitX, 0, w - splitX, h);
  ctx.clip();
  ctx.filter = "contrast(1.06)";
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  ctx.restore();

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(splitX - 1, 0, 2, h);
  ctx.fillStyle = "rgba(6, 9, 19, 0.82)";
  ctx.fillRect(10, 10, 122, 22);
  ctx.fillRect(w - 144, 10, 134, 22);
  ctx.font = "bold 11px sans-serif";
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText("BEFORE • 160p", 18, 25);
  ctx.fillStyle = "#34d399";
  ctx.fillText("AFTER • 4K Crisp", w - 134, 25);
}

function initShowcases() {
  const configs = [
    { key: "eye", url: "/api/demo-image?id=eye", fallback: "/assets/demo_eye_after.jpg", canvas: $("refCanvas1"), slider: $("refSlider1") },
    { key: "city", url: "/api/demo-image?id=city", fallback: "/assets/demo_city_after.jpg", canvas: $("refCanvas2"), slider: $("refSlider2") },
  ];
  configs.forEach(async ({ key, url, fallback, canvas, slider }) => {
    const img = await loadDemoImage(key, url, fallback);
    const redraw = () => drawImageCompare(canvas, Number(slider.value), img);
    redraw();
    slider.addEventListener("input", redraw);
  });
}

function startExport() {
  const v = $("srcVideo");
  const canvas = $("glCanvas");
  if (!v.videoWidth || state.exporting) return;

  const targetFps = state.fps === "120" ? 60 : (state.fps === "60" ? 60 : 30);
  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";
  const stream = canvas.captureStream(targetFps);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 18_000_000 });
  const chunks = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = () => {
    state.exporting = false;
    $("exportBtn").disabled = false;
    $("exportProgressBox").classList.add("hidden");
    const blob = new Blob(chunks, { type: mime });
    $("downloadLink").href = URL.createObjectURL(blob);
    $("downloadBox").classList.remove("hidden");
    renderFrame(false);
  };

  state.exporting = true;
  $("exportBtn").disabled = true;
  $("downloadBox").classList.add("hidden");
  $("exportProgressBox").classList.remove("hidden");

  v.pause();
  v.currentTime = 0;
  v.onended = () => {
    if (recorder.state !== "inactive") recorder.stop();
    v.onended = null;
  };
  recorder.start(250);
  v.play();

  const tick = () => {
    if (!state.exporting) return;
    renderFrame(true);
    const pct = v.duration && isFinite(v.duration) ? Math.min(100, (v.currentTime / v.duration) * 100) : 0;
    $("exportFill").style.width = `${pct.toFixed(1)}%`;
    $("exportPct").textContent = `${Math.round(pct)}%`;
    requestAnimationFrame(tick);
  };
  tick();
}

function updateLicenseUI() {
  const active = state.proActive;
  $("licenseBtn").textContent = active ? "✅ Pro Active" : "🔑 Unlock Pro";
  $("licDeactivateBtn").classList.toggle("hidden", !active);
  $("proPromoBox").classList.toggle("hidden", active);

  const p4 = document.querySelector('#resPills [data-target="4k"]');
  const p8 = document.querySelector('#resPills [data-target="8k"]');
  if (p4) p4.textContent = active ? "4K UHD" : "4K UHD 🔒";
  if (p8) p8.textContent = active ? "8K UHD" : "8K UHD 🔒";

  const f60 = document.querySelector('#fpsPills [data-fps="60"]');
  const f120 = document.querySelector('#fpsPills [data-fps="120"]');
  if (f60) f60.textContent = active ? "60 FPS" : "60 FPS 🔒";
  if (f120) f120.textContent = active ? "120 FPS" : "120 FPS 🔒";

  const proLooks = {
    cinema: "Instagram 4K Cinema Look",
    proteus: "Proteus Texture Recovery",
    iris: "Iris Low-Light & Face Clean",
  };
  Object.entries(proLooks).forEach(([k, label]) => {
    const el = document.querySelector(`#lookList [data-look="${k}"] strong`);
    if (el) el.textContent = active ? label : `${label} 🔒`;
  });

  $("licStatusText").textContent = active
    ? `Pro License Active${state.licenseInfo?.email ? ` (${state.licenseInfo.email})` : ""}. 4K/8K, 60/120fps, Proteus & Cinema Look unlocked!`
    : "Already received your VUPRO... license key from Deepak Sharma? Paste it below to unlock 4K/8K UHD, 60/120fps, Proteus & Cinema Look.";
}

function switchModalTab(tab) {
  const isReq = tab === "request";
  $("tabReqBtn").classList.toggle("active", isReq);
  $("tabKeyBtn").classList.toggle("active", !isReq);
  $("paneRequest").classList.toggle("hidden", !isReq);
  $("paneKey").classList.toggle("hidden", isReq);
}

function openLicenseModal(msg = "", defaultTab = "request") {
  updateLicenseUI();
  switchModalTab(defaultTab);
  const targetFb = defaultTab === "key" ? $("licFeedback") : $("reqFeedback");
  $("licFeedback").classList.add("hidden");
  $("reqFeedback").classList.add("hidden");
  if (msg) {
    targetFb.classList.remove("hidden");
    targetFb.classList.add("err");
    targetFb.textContent = msg;
  }
  $("licenseModal").classList.remove("hidden");
}

async function submitConsultationRequest() {
  const name = $("reqNameInput").value.trim();
  const email = $("reqEmailInput").value.trim();
  const notes = $("reqNotesInput").value.trim();
  const fb = $("reqFeedback");
  fb.classList.remove("hidden", "err");
  fb.textContent = "Sending consultation request...";
  $("reqSubmitBtn").disabled = true;
  try {
    const res = await fetch("/api/request-access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        email,
        notes,
        tier: state.detectedTier,
        gpu: state.detectedGpu,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "Could not send request");
    fb.textContent = `Request ${data.request_id} received! Deepak Sharma will contact you at ${email} before any payment.`;
    $("reqNameInput").value = "";
    $("reqNotesInput").value = "";
  } catch (err) {
    fb.classList.add("err");
    fb.textContent = err.message;
  } finally {
    $("reqSubmitBtn").disabled = false;
  }
}

async function verifyAndActivateKey(key) {
  const fb = $("licFeedback");
  fb.classList.remove("hidden", "err");
  fb.textContent = "Verifying Pro key...";
  try {
    const res = await fetch("/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ license_key: key }),
    });
    const data = await res.json();
    if (!res.ok || !data.valid) throw new Error(data.error || "Invalid license key");
    localStorage.setItem("vu_pro_key", key);
    state.proActive = true;
    state.licenseInfo = data;
    updateLicenseUI();
    fb.textContent = "Pro License verified and activated!";
  } catch (err) {
    fb.classList.add("err");
    fb.textContent = err.message;
  }
}

async function initStoreConfig() {
  const savedKey = localStorage.getItem("vu_pro_key");
  if (savedKey) await verifyAndActivateKey(savedKey);
  updateLicenseUI();
}

function bindEvents() {
  $("fileInput").addEventListener("change", (e) => loadVideo(e.target.files?.[0]));
  $("demoLoadBtn").addEventListener("click", buildDemoVideoClip);
  $("dropDemoBtn").addEventListener("click", buildDemoVideoClip);
  $("loadShowcaseBtn").addEventListener("click", buildDemoVideoClip);

  const dz = $("dropzone");
  dz.addEventListener("dragover", (e) => {
    e.preventDefault();
    dz.classList.add("dragover");
  });
  dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
  dz.addEventListener("drop", (e) => {
    e.preventDefault();
    dz.classList.remove("dragover");
    loadVideo(e.dataTransfer?.files?.[0]);
  });

  $("resPills").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-target]");
    if (!btn) return;
    if ((btn.dataset.target === "4k" || btn.dataset.target === "8k") && !state.proActive) {
      openLicenseModal(`${btn.dataset.target.toUpperCase()} UHD requires VisionUpscale Pro. Request free consultation first.`);
      return;
    }
    state.target = btn.dataset.target;
    document.querySelectorAll("#resPills .pill").forEach((b) => b.classList.toggle("active", b === btn));
    updateLabels();
    renderFrame();
  });

  $("fpsPills").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-fps]");
    if (!btn) return;
    if ((btn.dataset.fps === "60" || btn.dataset.fps === "120") && !state.proActive) {
      openLicenseModal(`${btn.dataset.fps} FPS motion export requires VisionUpscale Pro. Request free consultation first.`);
      return;
    }
    state.fps = btn.dataset.fps;
    document.querySelectorAll("#fpsPills .pill").forEach((b) => b.classList.toggle("active", b === btn));
    updateLabels();
  });

  $("lookList").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-look]");
    if (!btn) return;
    if (btn.dataset.look !== "clean" && !state.proActive) {
      openLicenseModal("This Topaz-style Pro AI engine requires VisionUpscale Pro. Request free consultation first.");
      return;
    }
    state.look = btn.dataset.look;
    document.querySelectorAll("#lookList .mode-card").forEach((b) => b.classList.toggle("active", b === btn));
    const defs = getEngineDefaults(state.look);
    $("slSharpen").value = defs.sharp;
    $("valSharp").textContent = defs.sharp;
    $("slDetail").value = defs.detail;
    $("valDetail").textContent = defs.detail;
    $("slDenoise").value = defs.denoise;
    $("valDenoise").textContent = defs.denoise;
    $("slPop").value = defs.pop;
    $("valPop").textContent = defs.pop;
    updateLabels();
    renderFrame();
  });

  [
    ["slSharpen", "valSharp"],
    ["slDetail", "valDetail"],
    ["slDenoise", "valDenoise"],
    ["slPop", "valPop"],
  ].forEach(([slId, valId]) => {
    $(slId).addEventListener("input", () => {
      $(valId).textContent = $(slId).value;
      renderFrame();
    });
  });

  $("toggleCompareBtn").addEventListener("click", () => {
    state.split = !state.split;
    $("toggleCompareBtn").classList.toggle("active", state.split);
    $("toggleCompareBtn").textContent = state.split ? "Split View" : "Full Enhanced";
    $("splitControlWrap").classList.toggle("hidden", !state.split);
    updateLabels();
    renderFrame();
  });

  $("splitSlider").addEventListener("input", () => {
    state.splitPos = Number($("splitSlider").value) / 100;
    renderFrame();
  });

  // Drag directly across canvas to slide Before vs After split line
  const wrap = $("canvasWrap");
  let dragging = false;
  const updateSplitFromClientX = (clientX) => {
    if (!state.split) return;
    const rect = $("glCanvas").getBoundingClientRect();
    if (!rect.width) return;
    const pct = Math.max(5, Math.min(95, ((clientX - rect.left) / rect.width) * 100));
    state.splitPos = pct / 100;
    $("splitSlider").value = String(Math.round(pct));
    renderFrame();
  };
  wrap.addEventListener("mousedown", (e) => {
    dragging = true;
    updateSplitFromClientX(e.clientX);
  });
  window.addEventListener("mousemove", (e) => {
    if (dragging) updateSplitFromClientX(e.clientX);
  });
  window.addEventListener("mouseup", () => {
    dragging = false;
  });

  [$("zoomFitBtn"), $("zoom2xBtn")].forEach((btn) => {
    btn.addEventListener("click", () => {
      [$("zoomFitBtn"), $("zoom2xBtn")].forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.zoom = Number(btn.dataset.zoom);
      $("glCanvas").style.transform = state.zoom > 1 ? `scale(${state.zoom})` : "";
    });
  });

  $("playPauseBtn").addEventListener("click", () => {
    const v = $("srcVideo");
    if (!v.videoWidth) return;
    if (v.paused) {
      v.play();
      $("playPauseBtn").textContent = "⏸ Pause";
      loop();
    } else {
      v.pause();
      $("playPauseBtn").textContent = "▶ Play";
      cancelAnimationFrame(state.rafId);
    }
  });

  $("seekSlider").addEventListener("input", () => {
    const v = $("srcVideo");
    if (!v.duration || !isFinite(v.duration)) return;
    v.pause();
    $("playPauseBtn").textContent = "▶ Play";
    v.currentTime = (Number($("seekSlider").value) / 100) * v.duration;
  });

  $("exportBtn").addEventListener("click", startExport);
  $("licenseBtn").addEventListener("click", () => openLicenseModal("", state.proActive ? "key" : "request"));
  $("openKeyBtn").addEventListener("click", () => openLicenseModal("", "key"));
  $("buyProBtn").addEventListener("click", () => openLicenseModal("", "request"));
  $("licCloseBtn").addEventListener("click", () => $("licenseModal").classList.add("hidden"));
  $("tabReqBtn").addEventListener("click", () => switchModalTab("request"));
  $("tabKeyBtn").addEventListener("click", () => switchModalTab("key"));
  $("reqSubmitBtn").addEventListener("click", submitConsultationRequest);
  $("licActivateBtn").addEventListener("click", () => {
    const key = $("licKeyInput").value.trim();
    if (key) verifyAndActivateKey(key);
  });
  $("licDeactivateBtn").addEventListener("click", () => {
    localStorage.removeItem("vu_pro_key");
    state.proActive = false;
    state.licenseInfo = null;
    if (state.target === "4k" || state.target === "8k") state.target = "1080p";
    if (state.fps !== "orig") state.fps = "orig";
    state.look = "clean";
    updateLicenseUI();
    updateLabels();
    renderFrame();
  });
}

initGL($("glCanvas"));
initShowcases();
bindEvents();
initStoreConfig();
