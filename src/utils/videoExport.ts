import type {
  ChatMessage,
  MemberStatusEvent,
  PlaybackConfig,
} from '../types/nightcord';
import type { PlaybackStep } from './nightcordState';
import {
  buildPlaybackTimeline,
  computePlaybackStepDelayMs,
  getInitialPlaybackCursor,
} from './nightcordState';

export type VideoExportLayout = 'desktop' | 'mobile';
export type VideoExportResolution = '360p' | '480p' | '720p' | '1080p' | '1440p' | '2160p';
export type VideoExportFps = 30 | 60;

export const VIDEO_EXPORT_RESOLUTIONS: readonly VideoExportResolution[] = [
  '360p',
  '480p',
  '720p',
  '1080p',
  '1440p',
  '2160p',
] as const;

export const VIDEO_EXPORT_RESOLUTION_LABELS: Record<VideoExportResolution, string> = {
  '360p': '360p',
  '480p': '480p',
  '720p': '720p',
  '1080p': '1080p',
  '1440p': '1440p (2K)',
  '2160p': '2160p (4K)',
};

export interface VideoExportDimensions {
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
}

const LANDSCAPE_DIMENSIONS: Record<VideoExportResolution, { width: number; height: number }> = {
  '360p': { width: 640, height: 360 },
  '480p': { width: 854, height: 480 },
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
  '1440p': { width: 2560, height: 1440 },
  '2160p': { width: 3840, height: 2160 },
};

const PORTRAIT_DIMENSIONS: Record<VideoExportResolution, { width: number; height: number }> = {
  '360p': { width: 360, height: 640 },
  '480p': { width: 480, height: 854 },
  '720p': { width: 720, height: 1280 },
  '1080p': { width: 1080, height: 1920 },
  '1440p': { width: 1440, height: 2560 },
  '2160p': { width: 2160, height: 3840 },
};

export function computeExportDimensions(
  layout: VideoExportLayout,
  resolution: VideoExportResolution
): VideoExportDimensions {
  if (layout === 'mobile') {
    const dim = PORTRAIT_DIMENSIONS[resolution];
    return {
      width: dim.width,
      height: dim.height,
      viewportWidth: 390,
      viewportHeight: 693,
    };
  }
  const dim = LANDSCAPE_DIMENSIONS[resolution];
  return {
    width: dim.width,
    height: dim.height,
    viewportWidth: 1280,
    viewportHeight: 720,
  };
}

export function computeRecommendedVideoBitrate(
  width: number,
  height: number,
  fps: VideoExportFps
): number {
  const pixels = width * height;
  const fpsFactor = fps >= 60 ? 1.45 : 1.0;
  // Crisp UI text & sharp borders benefit from healthy bitrate relative to pixel count
  const raw = Math.round(pixels * 3.8 * fpsFactor);
  return Math.max(1_500_000, Math.min(35_000_000, raw));
}

export interface SupportedVideoFormat {
  id: string;
  container: 'MP4' | 'WebM' | 'MOV' | 'MKV';
  codecLabel: string;
  mimeType: string;
  extension: 'mp4' | 'webm' | 'mov' | 'mkv';
  label: string;
}

interface CandidateVideoFormat {
  id: string;
  container: 'MP4' | 'WebM' | 'MOV' | 'MKV';
  codecLabel: string;
  mimeType: string;
  extension: 'mp4' | 'webm' | 'mov' | 'mkv';
}

const CANDIDATE_VIDEO_FORMATS: readonly CandidateVideoFormat[] = [
  // MP4 candidates
  {
    id: 'mp4-avc1-aac',
    container: 'MP4',
    codecLabel: 'H.264 + AAC',
    mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    extension: 'mp4',
  },
  {
    id: 'mp4-avc1-baseline-31',
    container: 'MP4',
    codecLabel: 'H.264 (Baseline 3.1) + AAC',
    mimeType: 'video/mp4;codecs=avc1.42001f,mp4a.40.2',
    extension: 'mp4',
  },
  {
    id: 'mp4-avc1-main-42',
    container: 'MP4',
    codecLabel: 'H.264 (Main) + AAC',
    mimeType: 'video/mp4;codecs=avc1.4d002a,mp4a.40.2',
    extension: 'mp4',
  },
  {
    id: 'mp4-avc1-generic',
    container: 'MP4',
    codecLabel: 'H.264 + AAC',
    mimeType: 'video/mp4;codecs=avc1,mp4a.40.2',
    extension: 'mp4',
  },
  {
    id: 'mp4-avc1',
    container: 'MP4',
    codecLabel: 'H.264',
    mimeType: 'video/mp4;codecs=avc1.42E01E',
    extension: 'mp4',
  },
  {
    id: 'mp4-avc1-short',
    container: 'MP4',
    codecLabel: 'H.264',
    mimeType: 'video/mp4;codecs=avc1',
    extension: 'mp4',
  },
  {
    id: 'mp4-hvc1',
    container: 'MP4',
    codecLabel: 'HEVC (H.265)',
    mimeType: 'video/mp4;codecs=hvc1',
    extension: 'mp4',
  },
  {
    id: 'mp4-default',
    container: 'MP4',
    codecLabel: 'Default',
    mimeType: 'video/mp4',
    extension: 'mp4',
  },
  // WebM candidates
  {
    id: 'webm-vp9-opus',
    container: 'WebM',
    codecLabel: 'VP9 + Opus',
    mimeType: 'video/webm;codecs=vp9,opus',
    extension: 'webm',
  },
  {
    id: 'webm-vp8-opus',
    container: 'WebM',
    codecLabel: 'VP8 + Opus',
    mimeType: 'video/webm;codecs=vp8,opus',
    extension: 'webm',
  },
  {
    id: 'webm-av1-opus',
    container: 'WebM',
    codecLabel: 'AV1 + Opus',
    mimeType: 'video/webm;codecs=av01.0.05M.08,opus',
    extension: 'webm',
  },
  {
    id: 'webm-vp9',
    container: 'WebM',
    codecLabel: 'VP9',
    mimeType: 'video/webm;codecs=vp9',
    extension: 'webm',
  },
  {
    id: 'webm-vp8',
    container: 'WebM',
    codecLabel: 'VP8',
    mimeType: 'video/webm;codecs=vp8',
    extension: 'webm',
  },
  {
    id: 'webm-default',
    container: 'WebM',
    codecLabel: 'Default',
    mimeType: 'video/webm',
    extension: 'webm',
  },
  // MOV candidates
  {
    id: 'mov-avc1-aac',
    container: 'MOV',
    codecLabel: 'H.264 + AAC',
    mimeType: 'video/quicktime;codecs=avc1.42E01E,mp4a.40.2',
    extension: 'mov',
  },
  {
    id: 'mov-default',
    container: 'MOV',
    codecLabel: 'QuickTime',
    mimeType: 'video/quicktime',
    extension: 'mov',
  },
  // MKV candidates
  {
    id: 'mkv-avc1-opus',
    container: 'MKV',
    codecLabel: 'H.264 + Opus',
    mimeType: 'video/x-matroska;codecs=avc1.42E01E,opus',
    extension: 'mkv',
  },
  {
    id: 'mkv-vp9-opus',
    container: 'MKV',
    codecLabel: 'VP9 + Opus',
    mimeType: 'video/x-matroska;codecs=vp9,opus',
    extension: 'mkv',
  },
  {
    id: 'mkv-default',
    container: 'MKV',
    codecLabel: 'Matroska',
    mimeType: 'video/x-matroska',
    extension: 'mkv',
  },
] as const;

export function detectSupportedVideoFormats(
  isTypeSupportedFn?: (mimeType: string) => boolean
): SupportedVideoFormat[] {
  const checker =
    isTypeSupportedFn ??
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (mime: string) => MediaRecorder.isTypeSupported(mime)
      : null);

  if (!checker) {
    return [];
  }

  const supported: SupportedVideoFormat[] = [];
  const seenMime = new Set<string>();
  const seenLabel = new Set<string>();
  for (const cand of CANDIDATE_VIDEO_FORMATS) {
    let ok = false;
    try {
      ok = Boolean(checker(cand.mimeType));
    } catch {
      ok = false;
    }
    const label = `${cand.container} (${cand.codecLabel})`;
    if (!ok || seenMime.has(cand.mimeType) || seenLabel.has(label)) {
      continue;
    }
    seenMime.add(cand.mimeType);
    seenLabel.add(label);
    supported.push({
      ...cand,
      label,
    });
  }
  return supported;
}

export interface ExportTimelineEvent {
  cursorAfter: number;
  timeMs: number;
  step: PlaybackStep;
}

export interface ExportTimelinePlan {
  steps: PlaybackStep[];
  initialCursor: number;
  events: ExportTimelineEvent[];
  totalDurationMs: number;
}

export const EXPORT_OUTRO_HOLD_MS = 1200;
export const EXPORT_INITIAL_HOLD_MS = 350;

export function computeExportTimelinePlan(
  messages: ChatMessage[],
  statusEvents: MemberStatusEvent[],
  config: PlaybackConfig,
  baseNow: Date = new Date()
): ExportTimelinePlan {
  const steps = buildPlaybackTimeline(
    messages,
    statusEvents,
    config.includeStatusEvents,
    baseNow
  );
  const initialCursor = getInitialPlaybackCursor(steps, config.startIndex);
  const events: ExportTimelineEvent[] = [];

  let currentMs = EXPORT_INITIAL_HOLD_MS;
  for (let cursor = initialCursor; cursor < steps.length; cursor += 1) {
    const delayMs =
      cursor === initialCursor
        ? 0
        : computePlaybackStepDelayMs(
            steps,
            cursor,
            config.pacingMode,
            config.evenIntervalSec,
            config.timelineSubMode,
            config.timelineScale
          );
    currentMs += Math.max(0, delayMs);
    events.push({
      cursorAfter: cursor + 1,
      timeMs: currentMs,
      step: steps[cursor],
    });
  }

  const totalDurationMs = Math.max(
    1500,
    currentMs + EXPORT_OUTRO_HOLD_MS
  );
  return {
    steps,
    initialCursor,
    events,
    totalDurationMs,
  };
}

export function getCursorAtTimeMs(plan: ExportTimelinePlan, timeMs: number): number {
  let cursor = plan.initialCursor;
  for (let i = 0; i < plan.events.length; i += 1) {
    if (plan.events[i].timeMs <= timeMs) {
      cursor = plan.events[i].cursorAfter;
    } else {
      break;
    }
  }
  return cursor;
}

// Approximates CSS cubic-bezier(0.22, 1, 0.36, 1) used by .nc-msg-enter
function easeOutQuintLike(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3.6);
}

export function computeMsgEnterStyle(ageMs: number): {
  opacity: number;
  translateY: number;
  scale: number;
} {
  if (ageMs >= 320) {
    return { opacity: 1, translateY: 0, scale: 1 };
  }
  if (ageMs <= 0) {
    return { opacity: 0, translateY: 10, scale: 0.985 };
  }
  const eased = easeOutQuintLike(ageMs / 320);
  return {
    opacity: Number(eased.toFixed(4)),
    translateY: Number(((1 - eased) * 10).toFixed(3)),
    scale: Number((0.985 + eased * 0.015).toFixed(4)),
  };
}

export function estimateEtaSeconds(elapsedMs: number, progressRatio: number): number | null {
  if (progressRatio <= 0.02 || elapsedMs < 400) {
    return null;
  }
  if (progressRatio >= 1) {
    return 0;
  }
  const totalEstMs = elapsedMs / progressRatio;
  return Math.max(0, Math.ceil((totalEstMs - elapsedMs) / 1000));
}

export function formatEtaDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) {
    return '--:--';
  }
  const clamped = Math.max(0, Math.round(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}:${String(remMins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function computeSafeExportFilename(
  channelTitle: string,
  layout: VideoExportLayout,
  resolution: VideoExportResolution,
  extension: string
): string {
  const safeTitle = (channelTitle || 'nightcord')
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+/, '')
    .slice(0, 48) || 'nightcord';
  const ext = extension.replace(/^\.+/, '').toLowerCase() || 'webm';
  return `${safeTitle}_${layout}_${resolution}.${ext}`;
}

function parseMediaLengthPx(rawVal: string): number | null {
  const match = /^([0-9]+(?:\.[0-9]+)?)(px|rem|em)?$/i.exec(rawVal.trim());
  if (!match) {
    return null;
  }
  const num = Number.parseFloat(match[1]);
  if (!Number.isFinite(num)) {
    return null;
  }
  const unit = (match[2] || 'px').toLowerCase();
  if (unit === 'rem' || unit === 'em') {
    return num * 16;
  }
  return num;
}

export function evaluateMediaQueryForViewport(
  query: string,
  viewportWidth: number,
  viewportHeight: number
): boolean {
  const trimmed = query.trim();
  if (!trimmed) {
    return true;
  }
  const alternatives = trimmed.split(',');
  for (const alt of alternatives) {
    const part = alt.trim();
    if (!part) {
      continue;
    }
    if (/\bprint\b/i.test(part) && !/\bscreen\b|\ball\b/i.test(part)) {
      continue;
    }
    if (/prefers-reduced-motion\s*:\s*reduce/i.test(part)) {
      continue;
    }
    if (/prefers-color-scheme\s*:\s*light/i.test(part)) {
      continue;
    }
    let matches = true;
    const minWidthRange = part.match(/width\s*>=\s*([0-9.]+(?:px|rem|em)?)/i);
    if (minWidthRange) {
      const val = parseMediaLengthPx(minWidthRange[1]);
      if (val !== null && viewportWidth < val) {
        matches = false;
      }
    }
    const maxWidthRange = part.match(/width\s*<=\s*([0-9.]+(?:px|rem|em)?)/i);
    if (maxWidthRange) {
      const val = parseMediaLengthPx(maxWidthRange[1]);
      if (val !== null && viewportWidth > val) {
        matches = false;
      }
    }
    const minWidthClassic = part.match(/min-width\s*:\s*([0-9.]+(?:px|rem|em)?)/i);
    if (minWidthClassic) {
      const val = parseMediaLengthPx(minWidthClassic[1]);
      if (val !== null && viewportWidth < val) {
        matches = false;
      }
    }
    const maxWidthClassic = part.match(/max-width\s*:\s*([0-9.]+(?:px|rem|em)?)/i);
    if (maxWidthClassic) {
      const val = parseMediaLengthPx(maxWidthClassic[1]);
      if (val !== null && viewportWidth > val) {
        matches = false;
      }
    }
    const minHeightClassic = part.match(/min-height\s*:\s*([0-9.]+(?:px|rem|em)?)/i);
    if (minHeightClassic) {
      const val = parseMediaLengthPx(minHeightClassic[1]);
      if (val !== null && viewportHeight < val) {
        matches = false;
      }
    }
    const maxHeightClassic = part.match(/max-height\s*:\s*([0-9.]+(?:px|rem|em)?)/i);
    if (maxHeightClassic) {
      const val = parseMediaLengthPx(maxHeightClassic[1]);
      if (val !== null && viewportHeight > val) {
        matches = false;
      }
    }
    const orientation = part.match(/orientation\s*:\s*(portrait|landscape)/i);
    if (orientation) {
      const wantPortrait = orientation[1].toLowerCase() === 'portrait';
      const isPortrait = viewportHeight >= viewportWidth;
      if (wantPortrait !== isPortrait) {
        matches = false;
      }
    }
    if (matches) {
      return true;
    }
  }
  return false;
}

/**
 * Evaluates @media blocks against a simulated target viewport (desktop 1280x720 or mobile 390x693)
 * and unwraps matching rules while dropping non-matching rules so SVG foreignObject always renders
 * the exact target device layout at any output resolution (360p through 4K).
 * Safely skips CSS comments and quoted strings so literal braces or "@media" text never break parsing.
 */
export function filterCssForViewport(
  cssText: string,
  viewportWidth: number,
  viewportHeight: number
): string {
  const out: string[] = [];
  let i = 0;
  const len = cssText.length;

  while (i < len) {
    const ch = cssText[i];
    // Preserve CSS comments verbatim without parsing @media inside them
    if (ch === '/' && cssText[i + 1] === '*') {
      const end = cssText.indexOf('*/', i + 2);
      if (end === -1) {
        out.push(cssText.slice(i));
        break;
      }
      out.push(cssText.slice(i, end + 2));
      i = end + 2;
      continue;
    }
    // Preserve quoted strings verbatim
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < len) {
        if (cssText[j] === '\\') {
          j += 2;
          continue;
        }
        if (cssText[j] === ch) {
          j += 1;
          break;
        }
        j += 1;
      }
      out.push(cssText.slice(i, j));
      i = j;
      continue;
    }
    if (
      ch === '@' &&
      cssText.startsWith('@media', i) &&
      (i + 6 >= len || /[\s(]/.test(cssText[i + 6]))
    ) {
      const openBrace = cssText.indexOf('{', i + 6);
      if (openBrace === -1) {
        out.push(cssText.slice(i));
        break;
      }
      const query = cssText.slice(i + 6, openBrace).trim();
      let depth = 1;
      let cursor = openBrace + 1;
      while (cursor < len && depth > 0) {
        const c = cssText[cursor];
        if (c === '/' && cssText[cursor + 1] === '*') {
          const end = cssText.indexOf('*/', cursor + 2);
          cursor = end === -1 ? len : end + 2;
          continue;
        }
        if (c === '"' || c === "'") {
          const quote = c;
          cursor += 1;
          while (cursor < len) {
            if (cssText[cursor] === '\\') {
              cursor += 2;
              continue;
            }
            if (cssText[cursor] === quote) {
              cursor += 1;
              break;
            }
            cursor += 1;
          }
          continue;
        }
        if (c === '{') {
          depth += 1;
        } else if (c === '}') {
          depth -= 1;
        }
        cursor += 1;
      }
      const inner = cssText.slice(openBrace + 1, Math.max(openBrace + 1, cursor - 1));
      if (evaluateMediaQueryForViewport(query, viewportWidth, viewportHeight)) {
        out.push(filterCssForViewport(inner, viewportWidth, viewportHeight));
      }
      i = cursor;
      continue;
    }
    out.push(ch);
    i += 1;
  }

  return out.join('');
}

export function collectAccessibleDocumentCss(): string {
  const chunks: string[] = [];
  if (typeof document === 'undefined' || !document.styleSheets) {
    return '';
  }
  for (let i = 0; i < document.styleSheets.length; i += 1) {
    const sheet = document.styleSheets[i];
    try {
      const rules = sheet.cssRules;
      if (!rules) {
        continue;
      }
      for (let j = 0; j < rules.length; j += 1) {
        chunks.push(rules[j].cssText);
      }
    } catch {
      // Skip cross-origin stylesheets that block cssRules access (fonts handled separately)
    }
  }
  return chunks.join('\n');
}

export interface UnicodeRange {
  start: number;
  end: number;
}

export function parseUnicodeRanges(rangeStr: string): UnicodeRange[] {
  const ranges: UnicodeRange[] = [];
  const parts = rangeStr.split(',');
  for (const raw of parts) {
    const token = raw.trim().replace(/^u\+/i, '');
    if (!token) {
      continue;
    }
    if (token.includes('?')) {
      const startHex = token.replace(/\?/g, '0');
      const endHex = token.replace(/\?/g, 'F');
      const start = Number.parseInt(startHex, 16);
      const end = Number.parseInt(endHex, 16);
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
        ranges.push({ start, end });
      }
      continue;
    }
    const [a, b] = token.split('-');
    const start = Number.parseInt(a, 16);
    const end = b !== undefined ? Number.parseInt(b, 16) : start;
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
      ranges.push({ start, end });
    }
  }
  return ranges;
}

export function textMatchesUnicodeRanges(text: string, ranges: UnicodeRange[]): boolean {
  if (ranges.length === 0) {
    return true;
  }
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) {
      continue;
    }
    for (let i = 0; i < ranges.length; i += 1) {
      if (cp >= ranges[i].start && cp <= ranges[i].end) {
        return true;
      }
    }
  }
  return false;
}

export function extractMatchingFontFaceBlocks(fontCss: string, usedText: string): string[] {
  const blocks: string[] = [];
  const re = /@font-face\s*\{[^}]*\}/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(fontCss)) !== null) {
    const block = match[0];
    const rangeMatch = /unicode-range\s*:\s*([^;}]+)/i.exec(block);
    if (!rangeMatch) {
      blocks.push(block);
      continue;
    }
    const ranges = parseUnicodeRanges(rangeMatch[1]);
    if (textMatchesUnicodeRanges(usedText, ranges)) {
      blocks.push(block);
    }
  }
  return blocks;
}

const fontDataUrlCache = new Map<string, string>();
const fontSheetCssCache = new Map<string, string>();

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), timeoutMs)
      : null;
  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    return res.ok ? res : null;
  } catch {
    return null;
  } finally {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
  }
}

/**
 * Best-effort fetcher & inliner for CORS-enabled Google Fonts stylesheets (Inter / Noto Sans JP).
 * Filters by unicode-range against usedText so only required woff2 subsets are downloaded and cached.
 */
export async function collectEmbeddedFontCss(
  usedText: string,
  options?: { maxFonts?: number; timeoutMs?: number }
): Promise<string> {
  if (typeof document === 'undefined' || typeof fetch !== 'function') {
    return '';
  }
  const maxFonts = options?.maxFonts ?? 10;
  const timeoutMs = options?.timeoutMs ?? 2500;
  const links = document.querySelectorAll('link[rel="stylesheet"][href]');
  const matchedBlocks: string[] = [];

  for (let i = 0; i < links.length; i += 1) {
    const href = links[i].getAttribute('href') || '';
    if (!/fonts\.googleapis\.com/i.test(href)) {
      continue;
    }
    let css = fontSheetCssCache.get(href);
    if (!css) {
      const res = await fetchWithTimeout(href, timeoutMs);
      if (!res) {
        continue;
      }
      css = await res.text();
      fontSheetCssCache.set(href, css);
    }
    matchedBlocks.push(...extractMatchingFontFaceBlocks(css, usedText));
  }

  if (matchedBlocks.length === 0) {
    return '';
  }

  const inlinedBlocks: string[] = [];
  let loadedCount = 0;
  for (const block of matchedBlocks) {
    if (loadedCount >= maxFonts) {
      break;
    }
    const urlMatch = /url\(\s*(['"]?)(https:\/\/[^'")]+)\1\s*\)/i.exec(block);
    if (!urlMatch) {
      continue;
    }
    const fontUrl = urlMatch[2];
    let dataUrl = fontDataUrlCache.get(fontUrl);
    if (!dataUrl) {
      const res = await fetchWithTimeout(fontUrl, timeoutMs);
      if (!res) {
        continue;
      }
      const blob = await res.blob();
      const encoded = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () =>
          resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
      if (!encoded) {
        continue;
      }
      if (fontDataUrlCache.size > 60) {
        fontDataUrlCache.clear();
      }
      fontDataUrlCache.set(fontUrl, encoded);
      dataUrl = encoded;
    }
    inlinedBlocks.push(block.replace(urlMatch[0], `url("${dataUrl}")`));
    loadedCount += 1;
  }

  return inlinedBlocks.join('\n');
}

const dataUrlCache = new Map<string, string>();

export async function inlineImageUrlAsDataUrl(src: string): Promise<string | null> {
  if (!src) {
    return null;
  }
  if (src.startsWith('data:')) {
    return src;
  }
  const cached = dataUrlCache.get(src);
  if (cached) {
    return cached;
  }
  try {
    const res = await fetch(src);
    if (!res.ok) {
      return null;
    }
    const blob = await res.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (dataUrl) {
      if (dataUrlCache.size > 160) {
        dataUrlCache.clear();
      }
      dataUrlCache.set(src, dataUrl);
    }
    return dataUrl;
  } catch {
    return null;
  }
}

export async function prepareRootMediaCache(rootEl: HTMLElement): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const imgs = rootEl.querySelectorAll('img');
  const promises: Promise<void>[] = [];
  for (let i = 0; i < imgs.length; i += 1) {
    const img = imgs[i];
    const src = img.currentSrc || img.getAttribute('src') || '';
    if (!src || src.startsWith('data:') || map.has(src)) {
      if (src.startsWith('data:')) {
        map.set(src, src);
      }
      continue;
    }
    promises.push(
      inlineImageUrlAsDataUrl(src).then((dataUrl) => {
        if (dataUrl) {
          map.set(src, dataUrl);
        }
      })
    );
  }
  await Promise.all(promises);
  return map;
}

export function buildSvgFrameDataUrl(params: {
  rootEl: HTMLElement;
  viewportWidth: number;
  viewportHeight: number;
  outputWidth: number;
  outputHeight: number;
  filteredCss: string;
  fontCss?: string;
  imageDataMap: Map<string, string>;
  enteringMsgAgesMs?: Map<string, number>;
}): string {
  const {
    rootEl,
    viewportWidth,
    viewportHeight,
    outputWidth,
    outputHeight,
    filteredCss,
    fontCss,
    imageDataMap,
    enteringMsgAgesMs,
  } = params;

  const clone = rootEl.cloneNode(true) as HTMLElement;
  clone.style.width = `${viewportWidth}px`;
  clone.style.height = `${viewportHeight}px`;
  clone.style.position = 'static';
  clone.style.transform = 'none';
  clone.style.opacity = '1';
  clone.style.visibility = 'visible';

  // Inline existing <img> srcs FIRST while liveImgs and clonedImgs indices are strictly 1:1
  const liveImgs = Array.from(rootEl.querySelectorAll('img'));
  const clonedImgs = Array.from(clone.querySelectorAll('img'));
  for (let i = 0; i < liveImgs.length && i < clonedImgs.length; i += 1) {
    const live = liveImgs[i];
    const cloned = clonedImgs[i];
    const src = live.currentSrc || live.getAttribute('src') || '';
    const inlined = src.startsWith('data:') ? src : imageDataMap.get(src);
    if (inlined) {
      cloned.setAttribute('src', inlined);
    }
  }

  // Snapshot static NodeLists for <canvas> and <video> BEFORE mutating clone DOM
  const liveCanvases = Array.from(rootEl.querySelectorAll('canvas'));
  const clonedCanvases = Array.from(clone.querySelectorAll('canvas'));
  const liveVideos = Array.from(rootEl.querySelectorAll('video'));
  const clonedVideos = Array.from(clone.querySelectorAll('video'));

  // Mirror canvas elements (WorkChannelIcon & NightcordAvatar) as crisp PNG <img> tags
  for (let i = 0; i < liveCanvases.length && i < clonedCanvases.length; i += 1) {
    const live = liveCanvases[i];
    const cloned = clonedCanvases[i];
    try {
      const dataUrl = live.toDataURL('image/png');
      const img = document.createElement('img');
      img.src = dataUrl;
      img.className = cloned.className;
      img.setAttribute(
        'style',
        cloned.getAttribute('style') || 'display:block;width:100%;height:100%;'
      );
      cloned.parentNode?.replaceChild(img, cloned);
    } catch {
      // Leave fallback intact
    }
  }

  // Mirror live <video> elements by rasterizing their current decoded frame into a PNG <img>
  for (let i = 0; i < liveVideos.length && i < clonedVideos.length; i += 1) {
    const live = liveVideos[i];
    const cloned = clonedVideos[i];
    if (live.readyState < 2 || live.videoWidth <= 0 || live.videoHeight <= 0) {
      continue;
    }
    try {
      const snapCanvas = document.createElement('canvas');
      snapCanvas.width = live.videoWidth;
      snapCanvas.height = live.videoHeight;
      const snapCtx = snapCanvas.getContext('2d');
      if (!snapCtx) {
        continue;
      }
      snapCtx.drawImage(live, 0, 0, snapCanvas.width, snapCanvas.height);
      const dataUrl = snapCanvas.toDataURL('image/png');
      const img = document.createElement('img');
      img.src = dataUrl;
      img.className = cloned.className;
      img.setAttribute(
        'style',
        cloned.getAttribute('style') || 'display:block;width:100%;height:100%;object-fit:cover;'
      );
      cloned.parentNode?.replaceChild(img, cloned);
    } catch {
      // Leave video poster/fallback intact if tainted
    }
  }

  // Preserve exact scroll position of scrollable panels (e.g. .nc-scroll message stream)
  const liveScrolls = rootEl.querySelectorAll('.nc-scroll');
  const clonedScrolls = clone.querySelectorAll('.nc-scroll');
  for (let i = 0; i < liveScrolls.length && i < clonedScrolls.length; i += 1) {
    const liveEl = liveScrolls[i] as HTMLElement;
    const clonedEl = clonedScrolls[i] as HTMLElement;
    const scrollTop = liveEl.scrollTop;
    if (scrollTop > 0) {
      const innerWrap = document.createElement('div');
      innerWrap.style.display = 'flex';
      innerWrap.style.flexDirection = 'column';
      innerWrap.style.gap = window.getComputedStyle(liveEl).gap || '0px';
      innerWrap.style.transform = `translateY(-${Math.round(scrollTop)}px)`;
      while (clonedEl.firstChild) {
        innerWrap.appendChild(clonedEl.firstChild);
      }
      clonedEl.style.overflow = 'hidden';
      clonedEl.style.gap = '0px';
      clonedEl.appendChild(innerWrap);
    }
  }

  // Apply deterministic entrance animation frames for newly revealed messages
  if (enteringMsgAgesMs && enteringMsgAgesMs.size > 0) {
    const msgNodes = clone.querySelectorAll('[data-message-id]');
    for (let i = 0; i < msgNodes.length; i += 1) {
      const node = msgNodes[i] as HTMLElement;
      const msgId = node.getAttribute('data-message-id');
      if (!msgId || !enteringMsgAgesMs.has(msgId)) {
        continue;
      }
      const style = computeMsgEnterStyle(enteringMsgAgesMs.get(msgId) ?? 320);
      node.classList.remove('nc-msg-enter');
      node.style.animation = 'none';
      node.style.opacity = String(style.opacity);
      node.style.transform = `translateY(${style.translateY}px) scale(${style.scale})`;
    }
  }

  // Disable live CSS animations inside the snapshot so every frame is strictly deterministic
  const staticOverrideCss = `
    * { animation: none !important; transition: none !important; box-sizing: border-box; }
    html, body { position: static !important; margin: 0 !important; padding: 0 !important; }
    .nc-scroll::-webkit-scrollbar { display: none; }
  `;

  // In SVG foreignObject, :root may match the outer <svg> rather than the XHTML root div,
  // so mirror :root variable declarations onto [data-nc-export-root] to keep Tailwind v4 tokens intact.
  const scopedCss = filteredCss.replace(/:root\b/g, ':root, [data-nc-export-root]');

  const wrapper = document.createElement('div');
  wrapper.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  wrapper.setAttribute('data-nc-export-root', 'true');
  wrapper.style.width = `${viewportWidth}px`;
  wrapper.style.height = `${viewportHeight}px`;
  wrapper.style.overflow = 'hidden';
  wrapper.style.display = 'flex';
  wrapper.style.flexDirection = 'column';
  wrapper.style.backgroundColor = '#3E365B';
  wrapper.style.color = '#EFEBF5';
  wrapper.style.fontFamily =
    "'Inter', 'Noto Sans JP', -apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Meiryo', sans-serif";

  const styleEl = document.createElement('style');
  styleEl.textContent = `${fontCss ? `${fontCss}\n` : ''}${scopedCss}\n${staticOverrideCss}`;
  wrapper.appendChild(styleEl);
  wrapper.appendChild(clone);

  const serializer = new XMLSerializer();
  const xhtml = serializer.serializeToString(wrapper);

  // Render SVG at native outputWidth x outputHeight with viewBox matching the simulated viewport
  // so text, icons, and borders rasterize crisply at 1080p/2K/4K without blurry upscaling!
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${outputWidth}" height="${outputHeight}" viewBox="0 0 ${viewportWidth} ${viewportHeight}">` +
    `<foreignObject x="0" y="0" width="${viewportWidth}" height="${viewportHeight}">` +
    xhtml +
    `</foreignObject></svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function drawSvgDataUrlToCanvas(
  ctx: CanvasRenderingContext2D,
  svgDataUrl: string,
  outputWidth: number,
  outputHeight: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'sync';
    img.onload = () => {
      try {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#3E365B';
        ctx.fillRect(0, 0, outputWidth, outputHeight);
        ctx.drawImage(img, 0, 0, outputWidth, outputHeight);
        resolve();
      } catch (err) {
        reject(err instanceof Error ? err : new Error('CANVAS_DRAW_FAILED'));
      }
    };
    img.onerror = () => reject(new Error('SVG_FRAME_DECODE_FAILED'));
    img.src = svgDataUrl;
  });
}

export async function probeForeignObjectCanvasSupport(): Promise<boolean> {
  if (typeof document === 'undefined') {
    return false;
  }
  try {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4">' +
      '<foreignObject x="0" y="0" width="4" height="4">' +
      '<div xmlns="http://www.w3.org/1999/xhtml" style="width:4px;height:4px;background:#45DDFD;"></div>' +
      '</foreignObject></svg>';
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('FOREIGN_OBJECT_DECODE_ERROR'));
      el.src = dataUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 4;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return false;
    }
    ctx.drawImage(img, 0, 0, 4, 4);
    // Throws SecurityError if foreignObject taints canvas (e.g. older Safari / WebView)
    const pixel = ctx.getImageData(2, 2, 1, 1).data;
    return pixel[3] > 0;
  } catch {
    return false;
  }
}

export async function probeVideoExportCapabilities(): Promise<{
  supported: boolean;
  hasMediaRecorder: boolean;
  hasCaptureStream: boolean;
  hasForeignObjectCanvas: boolean;
  hasAudioContext: boolean;
  formats: SupportedVideoFormat[];
  reason?: string;
}> {
  const hasMediaRecorder = typeof MediaRecorder !== 'undefined';
  const testCanvas =
    typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const hasCaptureStream = Boolean(testCanvas && typeof testCanvas.captureStream === 'function');
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;
  const hasAudioContext = Boolean(AudioCtx);
  const formats = detectSupportedVideoFormats();

  if (!hasMediaRecorder) {
    return {
      supported: false,
      hasMediaRecorder,
      hasCaptureStream,
      hasForeignObjectCanvas: false,
      hasAudioContext,
      formats,
      reason: 'MEDIA_RECORDER_UNSUPPORTED',
    };
  }
  if (!hasCaptureStream) {
    return {
      supported: false,
      hasMediaRecorder,
      hasCaptureStream,
      hasForeignObjectCanvas: false,
      hasAudioContext,
      formats,
      reason: 'CAPTURE_STREAM_UNSUPPORTED',
    };
  }
  if (formats.length === 0) {
    return {
      supported: false,
      hasMediaRecorder,
      hasCaptureStream,
      hasForeignObjectCanvas: false,
      hasAudioContext,
      formats,
      reason: 'NO_SUPPORTED_VIDEO_CODEC',
    };
  }
  const hasForeignObjectCanvas = await probeForeignObjectCanvasSupport();
  if (!hasForeignObjectCanvas) {
    return {
      supported: false,
      hasMediaRecorder,
      hasCaptureStream,
      hasForeignObjectCanvas,
      hasAudioContext,
      formats,
      reason: 'FOREIGN_OBJECT_CANVAS_TAINTED',
    };
  }
  return {
    supported: true,
    hasMediaRecorder,
    hasCaptureStream,
    hasForeignObjectCanvas,
    hasAudioContext,
    formats,
  };
}
