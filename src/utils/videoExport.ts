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
  const pixels = Math.max(1, width * height);
  const fpsFactor = fps >= 60 ? 1.32 : 1.0;
  // Flat dark UI screen recordings stay razor-sharp at moderate bitrates without choking
  // software VP9/H.264 encoders at 1080p, 1440p, and 2160p @ 60fps.
  const bitsPerPixel =
    pixels >= 3840 * 2160
      ? 1.45
      : pixels >= 2560 * 1440
        ? 1.85
        : pixels >= 1920 * 1080
          ? 2.25
          : pixels >= 1280 * 720
            ? 2.85
            : 3.4;
  const raw = Math.round(pixels * bitsPerPixel * fpsFactor);
  return Math.max(1_000_000, Math.min(18_000_000, raw));
}

export function selectFormatForAudioPresence(
  activeFormat: SupportedVideoFormat,
  supportedFormats: readonly SupportedVideoFormat[],
  hasAudioTrack: boolean
): SupportedVideoFormat {
  if (hasAudioTrack) {
    return activeFormat;
  }
  const hasAudioCodec = (mime: string): boolean => /\b(opus|vorbis|mp4a|aac|flac|mp3)\b/i.test(mime);
  if (!hasAudioCodec(activeFormat.mimeType)) {
    return activeFormat;
  }
  const sameContainerVideoOnly = supportedFormats.find(
    (fmt) => fmt.container === activeFormat.container && !hasAudioCodec(fmt.mimeType)
  );
  if (sameContainerVideoOnly) {
    return sameContainerVideoOnly;
  }
  return activeFormat;
}

export function computePrebakeBudgetBytes(outputWidth: number, outputHeight: number): number {
  const pixels = Math.max(1, Math.round(outputWidth) * Math.round(outputHeight));
  if (pixels >= 3840 * 2160) {
    return 224 * 1024 * 1024;
  }
  if (pixels >= 2560 * 1440) {
    return 160 * 1024 * 1024;
  }
  return 96 * 1024 * 1024;
}

export function shouldUseHighQualitySmoothing(
  isAnimating: boolean,
  outputWidth: number,
  outputHeight: number
): boolean {
  if (!isAnimating) {
    return true;
  }
  return outputWidth * outputHeight < 1920 * 1080;
}

export function computeCoverCropRect(
  srcWidth: number,
  srcHeight: number
): { sx: number; sy: number; sw: number; sh: number } {
  if (srcWidth <= 0 || srcHeight <= 0) {
    return { sx: 0, sy: 0, sw: 0, sh: 0 };
  }
  if (srcWidth === srcHeight) {
    return { sx: 0, sy: 0, sw: srcWidth, sh: srcHeight };
  }
  if (srcWidth > srcHeight) {
    return { sx: (srcWidth - srcHeight) / 2, sy: 0, sw: srcHeight, sh: srcHeight };
  }
  return { sx: 0, sy: (srcHeight - srcWidth) / 2, sw: srcWidth, sh: srcWidth };
}

export interface SupportedVideoFormat {
  id: string;
  container: 'MP4' | 'WebM' | 'MOV' | 'MKV';
  codecLabel: string;
  mimeType: string;
  extension: 'mp4' | 'webm' | 'mov' | 'mkv';
  label: string;
}

export type WebCodecsVideoSpec =
  | {
      kind: 'webm';
      docType: 'webm' | 'matroska';
      videoCodecId: 'V_VP9' | 'V_VP8';
      encoderCodec: string;
      encoderCodecs: string[];
      wantsAudio: boolean;
    }
  | {
      kind: 'mp4';
      encoderCodec: string;
      encoderCodecs: string[];
      wantsAudio: boolean;
    };

export function resolveWebCodecsVideoSpec(
  format: SupportedVideoFormat,
  width: number,
  height: number,
  fps: VideoExportFps
): WebCodecsVideoSpec | null {
  const lower = format.mimeType.toLowerCase();
  const pixels = Math.max(1, Math.round(width) * Math.round(height));

  if (format.extension === 'mp4') {
    // Only use H.264 MP4 WebCodecs path for H.264 / generic MP4 formats (skip HEVC/AV1 unless explicitly muxed)
    if (
      lower.includes('hvc1') ||
      lower.includes('hev1') ||
      lower.includes('av01') ||
      lower.includes('vp9') ||
      lower.includes('vp09')
    ) {
      return null;
    }
    const wantsAudio = /\b(mp4a|aac|opus)\b/.test(lower);
    let levels: string[];
    if (pixels > 2560 * 1440) {
      levels = fps >= 60 ? ['34', '33'] : ['33', '32']; // 5.2 / 5.1 / 5.0 for 4K
    } else if (pixels > 1920 * 1080) {
      levels = fps >= 60 ? ['32', '33'] : ['32', '33']; // 5.0 / 5.1 for 1440p (2K)
    } else if (pixels > 1280 * 720) {
      levels = fps >= 60 ? ['2a', '32'] : ['28', '2a']; // 4.2 / 4.0 for 1080p
    } else {
      levels = fps >= 60 ? ['20', '28'] : ['1f', '20']; // 3.2 / 3.1 for <=720p
    }
    const encoderCodecs: string[] = [];
    for (const lv of levels) {
      encoderCodecs.push(`avc1.6400${lv}`); // High profile
      encoderCodecs.push(`avc1.4d00${lv}`); // Main profile
      encoderCodecs.push(`avc1.4200${lv}`); // Baseline profile
    }
    return {
      kind: 'mp4',
      encoderCodec: encoderCodecs[0],
      encoderCodecs,
      wantsAudio,
    };
  }

  if (format.extension !== 'webm' && format.extension !== 'mkv') {
    return null;
  }
  const docType = format.extension === 'mkv' ? 'matroska' : 'webm';
  const wantsAudio = /\bopus\b/.test(lower);

  if (lower.includes('vp9') || lower.includes('vp09')) {
    let level = '31';
    if (pixels > 2560 * 1440) {
      level = fps >= 60 ? '51' : '50';
    } else if (pixels > 1920 * 1080) {
      level = fps >= 60 ? '50' : '41';
    } else if (pixels > 1280 * 720) {
      level = fps >= 60 ? '41' : '40';
    }
    const encoderCodec = `vp09.00.${level}.08`;
    return {
      kind: 'webm',
      docType,
      videoCodecId: 'V_VP9',
      encoderCodec,
      encoderCodecs: [encoderCodec],
      wantsAudio,
    };
  }
  if (lower.includes('vp8')) {
    return {
      kind: 'webm',
      docType,
      videoCodecId: 'V_VP8',
      encoderCodec: 'vp8',
      encoderCodecs: ['vp8'],
      wantsAudio,
    };
  }
  // Generic video/webm without explicit codec defaults to VP9 on WebCodecs-capable browsers
  if (lower === 'video/webm' || lower === 'video/x-matroska') {
    let level = '31';
    if (pixels > 2560 * 1440) {
      level = '51';
    } else if (pixels > 1920 * 1080) {
      level = '50';
    } else if (pixels > 1280 * 720) {
      level = '41';
    }
    const encoderCodec = `vp09.00.${level}.08`;
    return {
      kind: 'webm',
      docType,
      videoCodecId: 'V_VP9',
      encoderCodec,
      encoderCodecs: [encoderCodec],
      wantsAudio,
    };
  }
  return null;
}

interface CandidateVideoFormat {
  id: string;
  container: 'MP4' | 'WebM' | 'MOV' | 'MKV';
  codecLabel: string;
  mimeType: string;
  extension: 'mp4' | 'webm' | 'mov' | 'mkv';
}

const CANDIDATE_VIDEO_FORMATS: readonly CandidateVideoFormat[] = [
  // MP4 candidates (prefer avc3 / high-level profiles so 720p-4K never trigger avc1 resolution-change errors)
  {
    id: 'mp4-avc3-aac',
    container: 'MP4',
    codecLabel: 'H.264 + AAC',
    mimeType: 'video/mp4;codecs=avc3.4d0032,mp4a.40.2',
    extension: 'mp4',
  },
  {
    id: 'mp4-avc3-base-aac',
    container: 'MP4',
    codecLabel: 'H.264 + AAC',
    mimeType: 'video/mp4;codecs=avc3.42E01E,mp4a.40.2',
    extension: 'mp4',
  },
  {
    id: 'mp4-avc1-high-51-aac',
    container: 'MP4',
    codecLabel: 'H.264 (High 5.1) + AAC',
    mimeType: 'video/mp4;codecs=avc1.640033,mp4a.40.2',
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
    id: 'mp4-avc1-generic',
    container: 'MP4',
    codecLabel: 'H.264 + AAC',
    mimeType: 'video/mp4;codecs=avc1,mp4a.40.2',
    extension: 'mp4',
  },
  {
    id: 'mp4-avc3',
    container: 'MP4',
    codecLabel: 'H.264',
    mimeType: 'video/mp4;codecs=avc3',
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

export const EXPORT_MSG_ENTER_MS = 320;
export const EXPORT_SCROLL_SLIDE_MS = 280;

export function computeMsgEnterStyle(ageMs: number): {
  opacity: number;
  translateY: number;
  scale: number;
} {
  if (ageMs >= EXPORT_MSG_ENTER_MS) {
    return { opacity: 1, translateY: 0, scale: 1 };
  }
  if (ageMs <= 0) {
    return { opacity: 0, translateY: 10, scale: 0.985 };
  }
  const eased = easeOutQuintLike(ageMs / EXPORT_MSG_ENTER_MS);
  return {
    opacity: Number(eased.toFixed(4)),
    translateY: Number(((1 - eased) * 10).toFixed(3)),
    scale: Number((0.985 + eased * 0.015).toFixed(4)),
  };
}

// Smoothly interpolates remaining vertical scroll offset (from scrollDeltaPx down to 0)
export function computeScrollSlideOffset(
  scrollDeltaPx: number,
  ageMs: number,
  durationMs: number = EXPORT_SCROLL_SLIDE_MS
): number {
  if (!Number.isFinite(scrollDeltaPx) || scrollDeltaPx <= 0 || ageMs >= durationMs) {
    return 0;
  }
  if (ageMs <= 0) {
    return scrollDeltaPx;
  }
  const eased = easeOutQuintLike(ageMs / durationMs);
  return Number((scrollDeltaPx * (1 - eased)).toFixed(3));
}

export function shouldUseScrollSlide(scrollDeltaPx: number, streamHeightPx: number): boolean {
  if (!Number.isFinite(scrollDeltaPx) || !Number.isFinite(streamHeightPx) || streamHeightPx <= 0) {
    return false;
  }
  return scrollDeltaPx > 0.5 && scrollDeltaPx < streamHeightPx * 0.9;
}

export function computeMaxPrebakeSteps(
  outputWidth: number,
  outputHeight: number,
  budgetBytes: number = 128 * 1024 * 1024
): number {
  const bytesPerFrame = Math.max(1, Math.round(outputWidth) * Math.round(outputHeight) * 4);
  return Math.max(1, Math.min(24, Math.floor(budgetBytes / bytesPerFrame)));
}

export function computeEnteringSpriteRect(params: {
  left: number;
  top: number;
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  outputWidth: number;
  outputHeight: number;
  padPx?: number;
}): { x: number; y: number; w: number; h: number; centerX: number; centerY: number } | null {
  const { left, top, width, height, scaleX, scaleY, outputWidth, outputHeight, padPx = 8 } = params;
  if (width <= 0 || height <= 0 || outputWidth <= 0 || outputHeight <= 0) {
    return null;
  }
  const x0 = Math.max(0, Math.floor((left - padPx) * scaleX));
  const y0 = Math.max(0, Math.floor((top - padPx) * scaleY));
  const x1 = Math.min(outputWidth, Math.ceil((left + width + padPx) * scaleX));
  const y1 = Math.min(outputHeight, Math.ceil((top + height + padPx) * scaleY));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) {
    return null;
  }
  return {
    x: x0,
    y: y0,
    w,
    h,
    centerX: (left + width / 2) * scaleX,
    centerY: (top + height / 2) * scaleY,
  };
}

export function buildScopedExportCss(filteredCss: string, fontCss?: string): string {
  const staticOverrideCss = `
    * { animation: none !important; transition: none !important; box-sizing: border-box; }
    html, body { position: static !important; margin: 0 !important; padding: 0 !important; font-size: 16px !important; }
    [data-nc-export-root] { font-size: 16px; }
    .nc-scroll::-webkit-scrollbar { display: none; }
  `;
  const scopedCss = filteredCss.replace(/:root\b/g, ':root, [data-nc-export-root]');
  return `${fontCss ? `${fontCss}\n` : ''}${scopedCss}\n${staticOverrideCss}`;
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
    const gtWidthRange = part.match(/width\s*>\s*([0-9.]+(?:px|rem|em)?)/i);
    if (gtWidthRange) {
      const val = parseMediaLengthPx(gtWidthRange[1]);
      if (val !== null && viewportWidth <= val) {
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
    const ltWidthRange = part.match(/width\s*<\s*([0-9.]+(?:px|rem|em)?)/i);
    if (ltWidthRange) {
      const val = parseMediaLengthPx(ltWidthRange[1]);
      if (val !== null && viewportWidth >= val) {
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
    const minHeightRange = part.match(/height\s*>=\s*([0-9.]+(?:px|rem|em)?)/i);
    if (minHeightRange) {
      const val = parseMediaLengthPx(minHeightRange[1]);
      if (val !== null && viewportHeight < val) {
        matches = false;
      }
    }
    const gtHeightRange = part.match(/height\s*>\s*([0-9.]+(?:px|rem|em)?)/i);
    if (gtHeightRange) {
      const val = parseMediaLengthPx(gtHeightRange[1]);
      if (val !== null && viewportHeight <= val) {
        matches = false;
      }
    }
    const maxHeightRange = part.match(/height\s*<=\s*([0-9.]+(?:px|rem|em)?)/i);
    if (maxHeightRange) {
      const val = parseMediaLengthPx(maxHeightRange[1]);
      if (val !== null && viewportHeight > val) {
        matches = false;
      }
    }
    const ltHeightRange = part.match(/height\s*<\s*([0-9.]+(?:px|rem|em)?)/i);
    if (ltHeightRange) {
      const val = parseMediaLengthPx(ltHeightRange[1]);
      if (val !== null && viewportHeight >= val) {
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
    if (/hover\s*:\s*hover/i.test(part) && viewportWidth < 768) {
      matches = false;
    }
    if (/pointer\s*:\s*fine/i.test(part) && viewportWidth < 768) {
      matches = false;
    }
    if (/pointer\s*:\s*coarse/i.test(part) && viewportWidth >= 768) {
      matches = false;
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

export type SvgForeignObjectScaleMode = 'transform' | 'viewbox' | 'canvas-scale';

export function buildSvgFrameDataUrl(params: {
  rootEl: HTMLElement;
  viewportWidth: number;
  viewportHeight: number;
  outputWidth: number;
  outputHeight: number;
  filteredCss: string;
  fontCss?: string;
  precomputedStyleText?: string;
  imageDataMap: Map<string, string>;
  canvasDataUrlCache?: Map<HTMLCanvasElement, string>;
  enteringMsgAgesMs?: Map<string, number>;
  hiddenMsgIds?: Set<string>;
  isolateMsgIds?: Set<string>;
  stripNativeAvatars?: boolean;
  scaleMode?: SvgForeignObjectScaleMode;
}): string {
  const {
    rootEl,
    viewportWidth,
    viewportHeight,
    outputWidth,
    outputHeight,
    filteredCss,
    fontCss,
    precomputedStyleText,
    imageDataMap,
    canvasDataUrlCache,
    enteringMsgAgesMs,
    hiddenMsgIds,
    isolateMsgIds,
    stripNativeAvatars = false,
    scaleMode = 'transform',
  } = params;
  const isIsolateMode = Boolean(isolateMsgIds && isolateMsgIds.size > 0);

  const isDesktopLayout = viewportWidth >= 768;

  const clone = rootEl.cloneNode(true) as HTMLElement;
  clone.style.width = `${viewportWidth}px`;
  clone.style.height = `${viewportHeight}px`;
  clone.style.position = 'static';
  clone.style.transform = 'none';
  clone.style.opacity = '1';
  clone.style.visibility = 'visible';

  // Ensure desktop sidebar stays strictly relative 228px inside the simulated 1280x720 stage
  // even when exporting from a narrow phone or mobile WebView (< 768px)
  if (isDesktopLayout) {
    const sidebarEl = clone.querySelector('aside') as HTMLElement | null;
    if (sidebarEl) {
      sidebarEl.style.position = 'relative';
      sidebarEl.style.top = '0px';
      sidebarEl.style.left = '0px';
      sidebarEl.style.right = 'auto';
      sidebarEl.style.bottom = 'auto';
      sidebarEl.style.width = '228px';
      sidebarEl.style.minWidth = '228px';
      sidebarEl.style.maxWidth = '228px';
      sidebarEl.style.height = '100%';
      sidebarEl.style.transform = 'none';
      sidebarEl.style.setProperty('translate', 'none');
      sidebarEl.style.setProperty('--tw-translate-x', '0px');
      sidebarEl.style.setProperty('--tw-translate-y', '0px');
      sidebarEl.style.transition = 'none';
    }
  }

  // Inline existing <img> srcs FIRST while liveImgs and clonedImgs indices are strictly 1:1
  const liveImgs = Array.from(rootEl.querySelectorAll('img'));
  const clonedImgs = Array.from(clone.querySelectorAll('img'));
  for (let i = 0; i < liveImgs.length && i < clonedImgs.length; i += 1) {
    const live = liveImgs[i];
    const cloned = clonedImgs[i];
    if (stripNativeAvatars && live.closest('[data-testid^="avatar-"], [data-testid="work-channel-icon"]')) {
      cloned.setAttribute('src', '');
      cloned.style.visibility = 'hidden';
      continue;
    }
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

  // Mirror canvas elements (WorkChannelIcon & NightcordAvatar) as crisp PNG <img> tags,
  // or hide placeholders when Canvas 2D paints them natively after SVG decode.
  for (let i = 0; i < liveCanvases.length && i < clonedCanvases.length; i += 1) {
    const live = liveCanvases[i];
    const cloned = clonedCanvases[i];
    if (stripNativeAvatars && live.closest('[data-testid^="avatar-"], [data-testid="work-channel-icon"]')) {
      cloned.style.visibility = 'hidden';
      continue;
    }
    try {
      let dataUrl = canvasDataUrlCache?.get(live);
      if (!dataUrl) {
        dataUrl = live.toDataURL('image/png');
        canvasDataUrlCache?.set(live, dataUrl);
      }
      const img = document.createElement('img');
      img.src = dataUrl;
      img.className = cloned.className;
      img.setAttribute(
        'style',
        cloned.getAttribute('style') || 'display:block;width:100%;height:100%;object-fit:cover;'
      );
      const rect = live.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        img.setAttribute('width', String(Math.round(rect.width)));
        img.setAttribute('height', String(Math.round(rect.height)));
      }
      cloned.parentNode?.replaceChild(img, cloned);
    } catch {
      // Leave fallback intact
    }
  }

  if (stripNativeAvatars) {
    const avatarHolders = clone.querySelectorAll('[data-testid^="avatar-"], [data-testid="work-channel-icon"]');
    for (let i = 0; i < avatarHolders.length; i += 1) {
      const holder = avatarHolders[i] as HTMLElement;
      holder.style.visibility = 'hidden';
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

  // Preserve exact scroll position of scrollable panels (e.g. .nc-scroll message stream).
  // When pinned near the bottom (normal auto-playback), use flex-end + shrink-0 so the
  // newest messages align pixel-perfectly even if the live window breakpoint differed from viewportWidth.
  const liveScrolls = rootEl.querySelectorAll('.nc-scroll');
  const clonedScrolls = clone.querySelectorAll('.nc-scroll');
  for (let i = 0; i < liveScrolls.length && i < clonedScrolls.length; i += 1) {
    const liveEl = liveScrolls[i] as HTMLElement;
    const clonedEl = clonedScrolls[i] as HTMLElement;
    const scrollTop = liveEl.scrollTop;
    const maxScroll = Math.max(0, liveEl.scrollHeight - liveEl.clientHeight);
    const isNearBottom = maxScroll > 0 && maxScroll - scrollTop <= 28;
    if (isNearBottom) {
      const innerWrap = document.createElement('div');
      innerWrap.style.display = 'flex';
      innerWrap.style.flexDirection = 'column';
      innerWrap.style.flexShrink = '0';
      innerWrap.style.width = '100%';
      innerWrap.style.gap = 'inherit';
      while (clonedEl.firstChild) {
        innerWrap.appendChild(clonedEl.firstChild);
      }
      clonedEl.style.overflow = 'hidden';
      clonedEl.style.justifyContent = 'flex-end';
      clonedEl.appendChild(innerWrap);
    } else if (scrollTop > 0) {
      const innerWrap = document.createElement('div');
      innerWrap.style.display = 'flex';
      innerWrap.style.flexDirection = 'column';
      innerWrap.style.width = '100%';
      innerWrap.style.gap = 'inherit';
      innerWrap.style.transform = `translateY(-${Math.round(scrollTop)}px)`;
      while (clonedEl.firstChild) {
        innerWrap.appendChild(clonedEl.firstChild);
      }
      clonedEl.style.overflow = 'hidden';
      clonedEl.appendChild(innerWrap);
    }
  }

  // Apply deterministic entrance animation frames for newly revealed messages (and matching date dividers)
  if (enteringMsgAgesMs && enteringMsgAgesMs.size > 0) {
    const animNodes = clone.querySelectorAll('[data-message-id], [data-divider-for-message-id]');
    for (let i = 0; i < animNodes.length; i += 1) {
      const node = animNodes[i] as HTMLElement;
      const msgId =
        node.getAttribute('data-message-id') || node.getAttribute('data-divider-for-message-id');
      if (!msgId || !enteringMsgAgesMs.has(msgId)) {
        continue;
      }
      const style = computeMsgEnterStyle(enteringMsgAgesMs.get(msgId) ?? EXPORT_MSG_ENTER_MS);
      node.classList.remove('nc-msg-enter');
      node.style.animation = 'none';
      node.style.opacity = String(style.opacity);
      node.style.transform = `translateY(${style.translateY}px) scale(${style.scale})`;
    }
  }

  // Hide entering message rows (and their date dividers) while keeping layout identical for base layer caching
  if (hiddenMsgIds && hiddenMsgIds.size > 0) {
    const nodes = clone.querySelectorAll('[data-message-id], [data-divider-for-message-id]');
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i] as HTMLElement;
      const msgId =
        node.getAttribute('data-message-id') || node.getAttribute('data-divider-for-message-id');
      if (msgId && hiddenMsgIds.has(msgId)) {
        node.style.visibility = 'hidden';
        node.style.opacity = '0';
      }
    }
  }

  // Isolate specific entering message rows (and their dividers) on a fully transparent layer for 60fps Canvas compositing
  let isolateCss = '';
  if (isIsolateMode && isolateMsgIds) {
    clone.style.backgroundColor = 'transparent';
    clone.style.backgroundImage = 'none';
    const nodes = clone.querySelectorAll('[data-message-id], [data-divider-for-message-id]');
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i] as HTMLElement;
      const msgId =
        node.getAttribute('data-message-id') || node.getAttribute('data-divider-for-message-id');
      if (msgId && isolateMsgIds.has(msgId)) {
        node.setAttribute('data-nc-isolate-row', 'true');
      }
    }
    isolateCss = `
      [data-nc-export-root], [data-nc-export-root] * {
        visibility: hidden !important;
      }
      [data-nc-export-root], [data-nc-export-root] > *, [data-nc-export-root] aside, [data-nc-export-root] main, [data-nc-export-root] header, [data-nc-export-root] .nc-scroll {
        background-color: transparent !important;
        background-image: none !important;
        border-color: transparent !important;
      }
      [data-nc-isolate-row], [data-nc-isolate-row] * {
        visibility: visible !important;
      }
    `;
  }

  // Reuse precomputed scoped CSS whenever provided so animated frames skip regex passes
  const styleEl = document.createElement('style');
  const baseStyleText = precomputedStyleText ?? buildScopedExportCss(filteredCss, fontCss);
  styleEl.textContent = isolateCss ? `${baseStyleText}\n${isolateCss}` : baseStyleText;

  const innerRoot = document.createElement('div');
  innerRoot.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  innerRoot.setAttribute('data-nc-export-root', 'true');
  innerRoot.style.width = `${viewportWidth}px`;
  innerRoot.style.height = `${viewportHeight}px`;
  innerRoot.style.overflow = 'hidden';
  innerRoot.style.display = 'flex';
  innerRoot.style.flexDirection = 'column';
  innerRoot.style.backgroundColor = isIsolateMode ? 'transparent' : '#3E365B';
  innerRoot.style.color = '#EFEBF5';
  innerRoot.style.fontSize = '16px';
  innerRoot.style.fontFamily =
    "'Inter', 'Noto Sans JP', -apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Meiryo', sans-serif";

  let svgWidth = outputWidth;
  let svgHeight = outputHeight;
  let svgViewBox = `0 0 ${outputWidth} ${outputHeight}`;
  let foWidth = outputWidth;
  let foHeight = outputHeight;
  let rootNode: HTMLElement = innerRoot;

  if (scaleMode === 'transform' && (outputWidth !== viewportWidth || outputHeight !== viewportHeight)) {
    const scaleX = outputWidth / viewportWidth;
    const scaleY = outputHeight / viewportHeight;
    // Use an outer XHTML box sized to exact output pixels + explicit CSS transform scale from (0,0)
    // to avoid the infamous SVG viewBox + foreignObject scaling bugs in Safari, Firefox, and older WebViews.
    const outer = document.createElement('div');
    outer.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    outer.style.position = 'relative';
    outer.style.width = `${outputWidth}px`;
    outer.style.height = `${outputHeight}px`;
    outer.style.overflow = 'hidden';
    outer.style.margin = '0';
    outer.style.padding = '0';
    outer.style.backgroundColor = isIsolateMode ? 'transparent' : '#3E365B';
    outer.style.fontSize = '16px';

    innerRoot.style.position = 'absolute';
    innerRoot.style.left = '0';
    innerRoot.style.top = '0';
    innerRoot.style.transformOrigin = '0 0';
    innerRoot.style.transform = `scale(${scaleX}, ${scaleY})`;

    outer.appendChild(styleEl);
    outer.appendChild(innerRoot);
    innerRoot.appendChild(clone);
    rootNode = outer;
  } else if (scaleMode === 'canvas-scale') {
    // 1:1 native viewport SVG with zero SVG-level scaling; CanvasRenderingContext2D.drawImage handles scaling
    svgWidth = viewportWidth;
    svgHeight = viewportHeight;
    svgViewBox = `0 0 ${viewportWidth} ${viewportHeight}`;
    foWidth = viewportWidth;
    foHeight = viewportHeight;
    innerRoot.appendChild(styleEl);
    innerRoot.appendChild(clone);
  } else {
    // 'viewbox' mode or exact 1:1 (output === viewport)
    svgViewBox = `0 0 ${viewportWidth} ${viewportHeight}`;
    foWidth = viewportWidth;
    foHeight = viewportHeight;
    innerRoot.appendChild(styleEl);
    innerRoot.appendChild(clone);
  }

  const serializer = new XMLSerializer();
  const xhtml = serializer.serializeToString(rootNode);

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${svgWidth}" height="${svgHeight}" viewBox="${svgViewBox}">` +
    `<foreignObject x="0" y="0" width="${foWidth}" height="${foHeight}">` +
    xhtml +
    `</foreignObject></svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// Fast compact SVG builder for single entering message rows (+ optional date divider) or sidebar snapshots.
// Avoids cloning & rasterizing the entire UI chrome on every step transition.
export function buildCompactElementSvgDataUrl(params: {
  rootEl: HTMLElement;
  elements: HTMLElement[];
  viewportBoxWidth: number;
  viewportBoxHeight: number;
  outputWidth: number;
  outputHeight: number;
  precomputedStyleText: string;
  imageDataMap: Map<string, string>;
  canvasDataUrlCache?: Map<HTMLCanvasElement, string>;
  containerStyle?: {
    display?: string;
    flexDirection?: string;
    gap?: string;
    paddingTop?: string;
    paddingRight?: string;
    paddingBottom?: string;
    paddingLeft?: string;
    backgroundColor?: string;
  };
  stripNativeAvatars?: boolean;
  scaleMode?: SvgForeignObjectScaleMode;
}): string {
  const {
    elements,
    viewportBoxWidth,
    viewportBoxHeight,
    outputWidth,
    outputHeight,
    precomputedStyleText,
    imageDataMap,
    canvasDataUrlCache,
    containerStyle,
    stripNativeAvatars = false,
    scaleMode = 'transform',
  } = params;

  const isTransparent = !containerStyle?.backgroundColor || containerStyle.backgroundColor === 'transparent';
  const innerRoot = document.createElement('div');
  innerRoot.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  innerRoot.setAttribute('data-nc-export-root', 'true');
  innerRoot.style.width = `${viewportBoxWidth}px`;
  innerRoot.style.height = `${viewportBoxHeight}px`;
  innerRoot.style.overflow = 'hidden';
  innerRoot.style.display = containerStyle?.display || 'flex';
  innerRoot.style.flexDirection = containerStyle?.flexDirection || 'column';
  innerRoot.style.gap = containerStyle?.gap || '0px';
  innerRoot.style.paddingTop = containerStyle?.paddingTop || '0px';
  innerRoot.style.paddingRight = containerStyle?.paddingRight || '0px';
  innerRoot.style.paddingBottom = containerStyle?.paddingBottom || '0px';
  innerRoot.style.paddingLeft = containerStyle?.paddingLeft || '0px';
  innerRoot.style.backgroundColor = isTransparent ? 'transparent' : containerStyle!.backgroundColor!;
  innerRoot.style.color = '#EFEBF5';
  innerRoot.style.fontSize = '16px';
  innerRoot.style.boxSizing = 'border-box';
  innerRoot.style.fontFamily =
    "'Inter', 'Noto Sans JP', -apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Meiryo', sans-serif";

  for (let elIdx = 0; elIdx < elements.length; elIdx += 1) {
    const liveNode = elements[elIdx];
    const clonedNode = liveNode.cloneNode(true) as HTMLElement;
    clonedNode.classList.remove('nc-msg-enter');
    clonedNode.style.animation = 'none';
    clonedNode.style.opacity = '1';
    clonedNode.style.transform = 'none';
    if (elIdx === 0 && liveNode.tagName !== 'ASIDE') {
      clonedNode.style.marginTop = '0px';
    }

    // Lock desktop sidebar dimensions if this element is an <aside>
    if (liveNode.tagName === 'ASIDE') {
      clonedNode.style.position = 'relative';
      clonedNode.style.top = '0px';
      clonedNode.style.left = '0px';
      clonedNode.style.right = 'auto';
      clonedNode.style.bottom = 'auto';
      clonedNode.style.width = `${viewportBoxWidth}px`;
      clonedNode.style.minWidth = `${viewportBoxWidth}px`;
      clonedNode.style.maxWidth = `${viewportBoxWidth}px`;
      clonedNode.style.height = `${viewportBoxHeight}px`;
      clonedNode.style.transform = 'none';
      clonedNode.style.setProperty('translate', 'none');
      clonedNode.style.setProperty('--tw-translate-x', '0px');
      clonedNode.style.setProperty('--tw-translate-y', '0px');
      clonedNode.style.transition = 'none';
    }

    // Inline <img> srcs 1:1 (or hide when Canvas 2D paints avatars natively)
    const liveImgs = Array.from(liveNode.querySelectorAll('img'));
    const clonedImgs = Array.from(clonedNode.querySelectorAll('img'));
    for (let i = 0; i < liveImgs.length && i < clonedImgs.length; i += 1) {
      if (stripNativeAvatars && liveImgs[i].closest('[data-testid^="avatar-"], [data-testid="work-channel-icon"]')) {
        clonedImgs[i].setAttribute('src', '');
        clonedImgs[i].style.visibility = 'hidden';
        continue;
      }
      const src = liveImgs[i].currentSrc || liveImgs[i].getAttribute('src') || '';
      const inlined = src.startsWith('data:') ? src : imageDataMap.get(src);
      if (inlined) {
        clonedImgs[i].setAttribute('src', inlined);
      }
    }

    // Mirror <canvas> avatars/icons 1:1 (cached) or leave hidden placeholder for native Canvas 2D paint
    const liveCanvases = Array.from(liveNode.querySelectorAll('canvas'));
    const clonedCanvases = Array.from(clonedNode.querySelectorAll('canvas'));
    for (let i = 0; i < liveCanvases.length && i < clonedCanvases.length; i += 1) {
      const live = liveCanvases[i];
      const cloned = clonedCanvases[i];
      if (stripNativeAvatars && live.closest('[data-testid^="avatar-"], [data-testid="work-channel-icon"]')) {
        cloned.style.visibility = 'hidden';
        continue;
      }
      try {
        let dataUrl = canvasDataUrlCache?.get(live);
        if (!dataUrl) {
          dataUrl = live.toDataURL('image/png');
          canvasDataUrlCache?.set(live, dataUrl);
        }
        const img = document.createElement('img');
        img.src = dataUrl;
        img.className = cloned.className;
        img.setAttribute(
          'style',
          cloned.getAttribute('style') || 'display:block;width:100%;height:100%;object-fit:cover;'
        );
        const rect = live.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          img.setAttribute('width', String(Math.round(rect.width)));
          img.setAttribute('height', String(Math.round(rect.height)));
        }
        cloned.parentNode?.replaceChild(img, cloned);
      } catch {
        // Ignore tainted canvas
      }
    }

    if (stripNativeAvatars) {
      const avatarHolders = clonedNode.querySelectorAll('[data-testid^="avatar-"], [data-testid="work-channel-icon"]');
      for (let i = 0; i < avatarHolders.length; i += 1) {
        (avatarHolders[i] as HTMLElement).style.visibility = 'hidden';
      }
    }

    innerRoot.appendChild(clonedNode);
  }

  const styleEl = document.createElement('style');
  styleEl.textContent = precomputedStyleText;

  let svgWidth = outputWidth;
  let svgHeight = outputHeight;
  let svgViewBox = `0 0 ${outputWidth} ${outputHeight}`;
  let foWidth = outputWidth;
  let foHeight = outputHeight;
  let rootNode: HTMLElement = innerRoot;

  if (scaleMode === 'transform' && (outputWidth !== viewportBoxWidth || outputHeight !== viewportBoxHeight)) {
    const scaleX = outputWidth / viewportBoxWidth;
    const scaleY = outputHeight / viewportBoxHeight;
    const outer = document.createElement('div');
    outer.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    outer.style.position = 'relative';
    outer.style.width = `${outputWidth}px`;
    outer.style.height = `${outputHeight}px`;
    outer.style.overflow = 'hidden';
    outer.style.margin = '0';
    outer.style.padding = '0';
    outer.style.backgroundColor = isTransparent ? 'transparent' : containerStyle!.backgroundColor!;
    outer.style.fontSize = '16px';

    innerRoot.style.position = 'absolute';
    innerRoot.style.left = '0';
    innerRoot.style.top = '0';
    innerRoot.style.transformOrigin = '0 0';
    innerRoot.style.transform = `scale(${scaleX}, ${scaleY})`;

    outer.appendChild(styleEl);
    outer.appendChild(innerRoot);
    rootNode = outer;
  } else if (scaleMode === 'canvas-scale') {
    svgWidth = viewportBoxWidth;
    svgHeight = viewportBoxHeight;
    svgViewBox = `0 0 ${viewportBoxWidth} ${viewportBoxHeight}`;
    foWidth = viewportBoxWidth;
    foHeight = viewportBoxHeight;
    innerRoot.insertBefore(styleEl, innerRoot.firstChild);
  } else {
    svgViewBox = `0 0 ${viewportBoxWidth} ${viewportBoxHeight}`;
    foWidth = viewportBoxWidth;
    foHeight = viewportBoxHeight;
    innerRoot.insertBefore(styleEl, innerRoot.firstChild);
  }

  const serializer = new XMLSerializer();
  const xhtml = serializer.serializeToString(rootNode);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${svgWidth}" height="${svgHeight}" viewBox="${svgViewBox}">` +
    `<foreignObject x="0" y="0" width="${foWidth}" height="${foHeight}">` +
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

async function testForeignObjectScaleSvg(svg: string, outW: number, outH: number): Promise<boolean> {
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('FOREIGN_OBJECT_DECODE_ERROR'));
    el.src = dataUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return false;
  }
  ctx.clearRect(0, 0, outW, outH);
  ctx.drawImage(img, 0, 0, outW, outH);
  // Check top-left green (#00ff00), top-right blue (#0000ff), bottom-left yellow (#ffff00), bottom-right red (#ff0000)
  // Throws SecurityError if foreignObject taints canvas (older Safari / WebView)
  const tl = ctx.getImageData(4, 4, 1, 1).data;
  const tr = ctx.getImageData(outW - 4, 4, 1, 1).data;
  const bl = ctx.getImageData(4, outH - 4, 1, 1).data;
  const br = ctx.getImageData(outW - 4, outH - 4, 1, 1).data;
  const isGreen = tl[3] > 200 && tl[1] > 200 && tl[0] < 60 && tl[2] < 60;
  const isBlue = tr[3] > 200 && tr[2] > 200 && tr[0] < 60 && tr[1] < 60;
  const isYellow = bl[3] > 200 && bl[0] > 200 && bl[1] > 200 && bl[2] < 60;
  const isRed = br[3] > 200 && br[0] > 200 && br[1] < 60 && br[2] < 60;
  return isGreen && isBlue && isYellow && isRed;
}

const PROBE_INNER_HTML =
  '<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:20px;height:20px;background:#00ff00;margin:0;padding:0;overflow:hidden;">' +
  '<div style="position:absolute;right:0;top:0;width:6px;height:6px;background:#0000ff;"></div>' +
  '<div style="position:absolute;left:0;bottom:0;width:6px;height:6px;background:#ffff00;"></div>' +
  '<div style="position:absolute;right:0;bottom:0;width:6px;height:6px;background:#ff0000;"></div>' +
  '</div>';

export async function probeForeignObjectScalingMode(): Promise<SvgForeignObjectScaleMode | null> {
  if (typeof document === 'undefined') {
    return null;
  }
  const outW = 40;
  const outH = 40;

  // 1. Test explicit CSS transform scale (most reliable cross-browser native-res rendering)
  try {
    const transformSvg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${outW} ${outH}">` +
      `<foreignObject x="0" y="0" width="${outW}" height="${outH}">` +
      `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${outW}px;height:${outH}px;overflow:hidden;margin:0;padding:0;">` +
      `<div style="position:absolute;left:0;top:0;width:20px;height:20px;transform-origin:0 0;transform:scale(2,2);">` +
      PROBE_INNER_HTML +
      `</div></div></foreignObject></svg>`;
    if (await testForeignObjectScaleSvg(transformSvg, outW, outH)) {
      return 'transform';
    }
  } catch {
    // Try next strategy (or fail cleanly if tainted)
  }

  // 2. Test SVG viewBox scaling
  try {
    const viewboxSvg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 20 20">` +
      `<foreignObject x="0" y="0" width="20" height="20">` +
      PROBE_INNER_HTML +
      `</foreignObject></svg>`;
    if (await testForeignObjectScaleSvg(viewboxSvg, outW, outH)) {
      return 'viewbox';
    }
  } catch {
    // Try next strategy
  }

  // 3. Test 1:1 foreignObject scaled by Canvas drawImage (zero SVG scaling)
  try {
    const canvasSvg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20">` +
      `<foreignObject x="0" y="0" width="20" height="20">` +
      PROBE_INNER_HTML +
      `</foreignObject></svg>`;
    if (await testForeignObjectScaleSvg(canvasSvg, outW, outH)) {
      return 'canvas-scale';
    }
  } catch {
    return null;
  }

  return null;
}

export async function probeForeignObjectCanvasSupport(): Promise<boolean> {
  return (await probeForeignObjectScalingMode()) !== null;
}

export async function probeVideoExportCapabilities(): Promise<{
  supported: boolean;
  hasMediaRecorder: boolean;
  hasCaptureStream: boolean;
  hasForeignObjectCanvas: boolean;
  svgScaleMode: SvgForeignObjectScaleMode;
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
      svgScaleMode: 'transform',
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
      svgScaleMode: 'transform',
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
      svgScaleMode: 'transform',
      hasAudioContext,
      formats,
      reason: 'NO_SUPPORTED_VIDEO_CODEC',
    };
  }
  const detectedScaleMode = await probeForeignObjectScalingMode();
  if (!detectedScaleMode) {
    return {
      supported: false,
      hasMediaRecorder,
      hasCaptureStream,
      hasForeignObjectCanvas: false,
      svgScaleMode: 'transform',
      hasAudioContext,
      formats,
      reason: 'FOREIGN_OBJECT_CANVAS_TAINTED',
    };
  }
  return {
    supported: true,
    hasMediaRecorder,
    hasCaptureStream,
    hasForeignObjectCanvas: true,
    svgScaleMode: detectedScaleMode,
    hasAudioContext,
    formats,
  };
}
