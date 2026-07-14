/**
 * rag-scaffold.js — reusable in-browser RAG spine for the AI-consulting portfolio.
 *
 * Transformers.js embeddings (all-MiniLM-L6-v2) + in-memory cosine retrieval.
 * Zero server, zero cost, fully client-side. Built inside GrantMatch (portfolio app 01);
 * reused by BenefitsBridge (03) and ShiftPilot (04).
 *
 * Design constraints (portfolio-wide):
 *   - Free-first / local-capable: model runs in the visitor's browser, nothing leaves it.
 *   - Small corpus: a plain JS array + cosine is correct here; a vector DB would be overkill.
 *   - Deterministic retrieval: same corpus + query -> same ranked chunks.
 *
 * Usage:
 *   import { loadEmbedder, buildIndex, chunkText } from './rag-scaffold.js';
 *   const embed  = await loadEmbedder({ onProgress: p => console.log(p) });
 *   const chunks = docs.flatMap(d => chunkText(d.text, { source: d.source }));
 *   const index  = await buildIndex(chunks, embed);
 *   const hits   = index.retrieve('required attachments', 5);
 *
 * The embedder loads Transformers.js from a CDN by default. When bundling for a strict-CSP
 * host, pass your own `pipeline` via loadEmbedder({ pipeline }).
 */

const DEFAULT_MODEL = 'Xenova/all-MiniLM-L6-v2';
const CDN = 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2';

/**
 * Load the sentence-embedding model and return an async embed(text) -> Float32Array.
 * @param {object}   [opts]
 * @param {string}   [opts.model]      HF model id (feature-extraction pipeline).
 * @param {function} [opts.onProgress] Called with Transformers.js progress events {status, progress}.
 * @param {function} [opts.pipeline]   Inject a pipeline factory (skips the CDN import; for bundlers/CSP).
 * @returns {Promise<(text:string)=>Promise<Float32Array>>}
 */
export async function loadEmbedder({ model = DEFAULT_MODEL, onProgress, pipeline } = {}) {
  let makePipeline = pipeline;
  if (!makePipeline) {
    const mod = await import(/* @vite-ignore */ `${CDN}`);
    if (mod.env) mod.env.allowLocalModels = false; // browser artifact: always fetch from HF hub
    makePipeline = mod.pipeline;
  }
  const extractor = await makePipeline('feature-extraction', model, {
    progress_callback: onProgress,
  });
  // Mean-pooled + L2-normalized sentence embedding -> plain Float32Array.
  return async function embed(text) {
    const out = await extractor(text, { pooling: 'mean', normalize: true });
    return out.data instanceof Float32Array ? out.data : Float32Array.from(out.data);
  };
}

/**
 * Split a document into overlapping passages with metadata.
 * Sentence-aware: never cuts mid-sentence; packs sentences up to ~targetTokens.
 * Token count is approximated as words / 0.75 (a decent English heuristic — no tokenizer needed).
 *
 * @param {string} text
 * @param {object} [opts]
 * @param {number} [opts.targetTokens=300]  Soft cap per chunk.
 * @param {number} [opts.overlapTokens=40]  Sentences re-included at the head of the next chunk.
 * @param {string} [opts.source='doc']      Source label carried onto every chunk.
 * @param {RegExp} [opts.sectionRegex]      If given, lines matching become the running `section`.
 * @returns {Array<{text:string, source:string, section:string}>}
 */
export function chunkText(text, {
  targetTokens = 300, overlapTokens = 40, source = 'doc', sectionRegex = null,
} = {}) {
  const approxTokens = (s) => Math.ceil(s.trim().split(/\s+/).filter(Boolean).length / 0.75);
  const chunks = [];
  let section = '';

  // Track section headings while we walk the text, if a sectionRegex was supplied.
  const lines = text.split(/\n/);
  const withSections = [];
  for (const line of lines) {
    if (sectionRegex && sectionRegex.test(line.trim()) && line.trim().length < 120) {
      section = line.trim();
    }
    withSections.push({ line, section });
  }
  const rejoined = withSections.map((x) => x.line).join('\n');

  // Sentence split (keep terminators). Falls back to the whole doc if it has no punctuation.
  const sentences = rejoined.match(/[^.!?\n]+[.!?]?(?:\s+|$)/g) || [rejoined];
  let buf = [];
  let bufTokens = 0;
  let sectionAtStart = withSections[0]?.section || '';

  const flush = () => {
    const body = buf.join(' ').replace(/\s+/g, ' ').trim();
    if (body) chunks.push({ text: body, source, section: sectionAtStart });
  };

  let charCursor = 0;
  for (const sent of sentences) {
    // Best-effort: attribute this sentence to the section active at its position.
    const idx = rejoined.indexOf(sent.trim(), charCursor);
    if (idx >= 0) {
      const upto = rejoined.slice(0, idx).split(/\n/).length - 1;
      sectionAtStart = buf.length === 0 ? (withSections[upto]?.section || section) : sectionAtStart;
      charCursor = idx + sent.length;
    }
    const t = approxTokens(sent);
    if (bufTokens + t > targetTokens && buf.length) {
      flush();
      // Carry an overlap tail into the next chunk for context continuity.
      const tail = [];
      let tailTokens = 0;
      for (let i = buf.length - 1; i >= 0 && tailTokens < overlapTokens; i--) {
        tail.unshift(buf[i]);
        tailTokens += approxTokens(buf[i]);
      }
      buf = tail;
      bufTokens = tailTokens;
    }
    buf.push(sent.trim());
    bufTokens += t;
  }
  flush();
  return chunks;
}

/** Cosine similarity of two equal-length, L2-normalized (or not) vectors. */
export function cosineSimilarity(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/**
 * Embed every chunk and return an index object with a retrieve() method.
 * @param {Array<{text:string, source?:string, section?:string}>} chunks
 * @param {(text:string)=>Promise<Float32Array>} embed
 * @param {object} [opts]
 * @param {function} [opts.onProgress] Called with (done, total) as embedding proceeds.
 * @returns {Promise<{chunks:Array, retrieve:(q:string,k?:number)=>Promise<Array>}>}
 */
export async function buildIndex(chunks, embed, { onProgress } = {}) {
  const vectors = [];
  for (let i = 0; i < chunks.length; i++) {
    vectors.push(await embed(chunks[i].text));
    if (onProgress) onProgress(i + 1, chunks.length);
  }
  const stored = chunks.map((c, i) => ({ ...c, vector: vectors[i] }));

  async function retrieve(query, k = 5) {
    const q = await embed(query);
    return stored
      .map((c) => ({
        text: c.text, source: c.source || 'doc', section: c.section || '',
        score: cosineSimilarity(q, c.vector),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, k);
  }

  return { chunks: stored, retrieve };
}

/**
 * Minimal retrieval-results renderer (no framework). Returns an HTML string of ranked hits,
 * each with its similarity score and source — enough for a "show your work" retrieval panel.
 * @param {Array<{text:string, source:string, section:string, score:number}>} hits
 * @returns {string} HTML
 */
export function renderHits(hits) {
  if (!hits || !hits.length) return '<p class="rag-empty">No passages retrieved.</p>';
  return hits.map((h) => `
    <div class="rag-hit">
      <div class="rag-hit-meta">
        <span class="rag-hit-source">${escapeHtml(h.source)}${h.section ? ' · ' + escapeHtml(h.section) : ''}</span>
        <span class="rag-hit-score">${(h.score * 100).toFixed(0)}% match</span>
      </div>
      <p class="rag-hit-text">${escapeHtml(h.text)}</p>
    </div>`).join('');
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
