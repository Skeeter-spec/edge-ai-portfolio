/**
 * preprocess.js — ReClaim Vision's capture quality gate. Pure, DOM-light, LLM-free.
 *
 * The portfolio thesis is "verifiable tools, not AI wrappers." Part of trusting a grade is
 * refusing to grade a photo that can't support one. A blurry or dark image must trigger a
 * re-shoot, NOT a confident wrong grade (acceptance criterion: "Quality gate works"). This is
 * the fab-inspection discipline — reject the frame before the classifier, don't let bad input
 * masquerade as a low-confidence pass.
 *
 * Nothing here calls the VLM. It reads pixels off a canvas and returns objective metrics + a
 * verdict, so the gate is testable in Node against fixture pixel arrays (see test.mjs) and its
 * thresholds are inspectable, not hidden in the model.
 *
 * Interface contract (feeds ReClaim's `reshootNeeded` in the GradeResult shape):
 *   QualityReport { ok, reshootNeeded, metrics:{ blurScore, brightness, width, height },
 *                   issues:[{ type:"blur"|"dark"|"bright"|"tiny", note }] }
 */

/** Thresholds — tuned for phone photos of a device on a table. Exported so they're auditable. */
export const QUALITY = {
  BLUR_MIN: 60,      // variance-of-Laplacian below this = too soft/out-of-focus
  DARK_MIN: 40,      // mean luminance (0–255) below this = underexposed
  BRIGHT_MAX: 245,   // mean luminance above this = blown-out / glare
  MIN_EDGE: 240,     // shorter image edge (px) below this = too small to grade reliably
};

/**
 * Convert an ImageData-like { data:Uint8ClampedArray, width, height } to a Float32 grayscale
 * plane (Rec. 601 luma). Kept standalone so tests can hand in a synthetic plane.
 */
export function toGray({ data, width, height }) {
  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  return { gray, width, height };
}

/** Mean luminance (0–255) of a grayscale plane. */
export function meanBrightness({ gray }) {
  let sum = 0;
  for (let i = 0; i < gray.length; i++) sum += gray[i];
  return gray.length ? sum / gray.length : 0;
}

/**
 * Variance of the Laplacian — the standard focus/sharpness measure. A sharp image has strong
 * second-derivative energy at edges (high variance); a blurred one is flat (low variance).
 * 3×3 Laplacian kernel [[0,1,0],[1,-4,1],[0,1,0]], borders skipped.
 */
export function laplacianVariance({ gray, width, height }) {
  if (width < 3 || height < 3) return 0;
  const lap = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const v = gray[i - width] + gray[i + width] + gray[i - 1] + gray[i + 1] - 4 * gray[i];
      lap.push(v);
    }
  }
  const n = lap.length;
  if (!n) return 0;
  let mean = 0;
  for (const v of lap) mean += v;
  mean /= n;
  let varSum = 0;
  for (const v of lap) varSum += (v - mean) * (v - mean);
  return varSum / n;
}

/**
 * The gate. Takes ImageData (from a canvas) and returns a QualityReport. Pure — no DOM.
 * Any triggered issue sets reshootNeeded=true so the app prompts a re-shoot instead of grading.
 */
export function assessQuality(imageData) {
  const { width, height } = imageData;
  const plane = toGray(imageData);
  const blurScore = laplacianVariance(plane);
  const brightness = meanBrightness(plane);
  const shortEdge = Math.min(width, height);

  const issues = [];
  if (shortEdge < QUALITY.MIN_EDGE) {
    issues.push({ type: 'tiny', note: `Image is only ${width}×${height}px — too small to grade reliably. Move closer or use a higher-resolution photo.` });
  }
  if (blurScore < QUALITY.BLUR_MIN) {
    issues.push({ type: 'blur', note: 'Photo looks out of focus. Hold steady and tap to focus before capturing.' });
  }
  if (brightness < QUALITY.DARK_MIN) {
    issues.push({ type: 'dark', note: 'Photo is too dark to see damage. Add light or move to a brighter spot.' });
  } else if (brightness > QUALITY.BRIGHT_MAX) {
    issues.push({ type: 'bright', note: 'Photo is washed out by glare. Reduce direct light or reflections and re-shoot.' });
  }

  return {
    ok: issues.length === 0,
    reshootNeeded: issues.length > 0,
    metrics: {
      blurScore: Math.round(blurScore),
      brightness: Math.round(brightness),
      width,
      height,
    },
    issues,
  };
}

/**
 * Browser convenience: draw an <img>/<video>/ImageBitmap onto an offscreen canvas (downscaled
 * for speed — quality metrics are scale-tolerant) and run assessQuality on the pixels.
 * Downscaling to a ~480px short edge keeps the Laplacian pass fast without changing the verdict.
 */
export function assessElement(source, { maxEdge = 480 } = {}) {
  const sw = source.videoWidth || source.naturalWidth || source.width;
  const sh = source.videoHeight || source.naturalHeight || source.height;
  if (!sw || !sh) throw new Error('Source has no dimensions yet — wait for it to load before assessing.');

  const scale = Math.min(1, maxEdge / Math.min(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  // Report the TRUE source resolution in metrics (the tiny-image check must see real px, not the downscale).
  const report = assessQuality(imageData);
  report.metrics.width = sw;
  report.metrics.height = sh;
  if (Math.min(sw, sh) < QUALITY.MIN_EDGE && !report.issues.some((i) => i.type === 'tiny')) {
    report.issues.unshift({ type: 'tiny', note: `Image is only ${sw}×${sh}px — too small to grade reliably.` });
    report.ok = false;
    report.reshootNeeded = true;
  }
  return report;
}
