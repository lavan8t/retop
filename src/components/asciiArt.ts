import React, { useEffect, useRef, useState } from 'react';
import { getExtUrl } from '../utils/url';
import { campusFromHost, isVtopHost } from '../utils/campus';
import type { VtopCampus } from '../utils/vtopClient';

export type AsciiArtType = 'TT' | 'SMV' | 'MGR' | 'CC' | 'AP' | 'BPL';

export interface AsciiLayoutConfig {
  charW: number;
  charH: number;
  fontSize: string;
  lineH: string;
  marginRight: string;
}

export const getAsciiConfig = (type: AsciiArtType): AsciiLayoutConfig => {
  switch (type) {
    case 'BPL':
      return {
        charW: 6,
        charH: 9.2,
        fontSize: '10px',
        lineH: '9.2px',
        marginRight: '0px',
      };
    case 'CC':
    case 'AP':
      return {
        charW: 2.5,
        charH: 4,
        fontSize: '4px',
        lineH: '4px',
        marginRight: '0px',
      };
    case 'SMV':
      return {
        charW: 2.5,
        charH: 4,
        fontSize: '4.2px',
        lineH: '4px',
        marginRight: '0px',
      };
    case 'MGR':
      return {
        charW: 2.9,
        charH: 4.4,
        fontSize: '4.8px',
        lineH: '4.4px',
        marginRight: '0px',
      };
    case 'TT':
    default:
      return {
        charW: 4.2,
        charH: 7,
        fontSize: '7px',
        lineH: '7px',
        marginRight: '0px',
      };
  }
};

export const asciiTypesForCampus = (campus?: VtopCampus): AsciiArtType[] => {
  if (campus === 'chennai') return ['CC'];
  if (campus === 'vitap') return ['AP'];
  if (campus === 'bhopal') return ['BPL'];
  return ['TT', 'SMV', 'MGR'];
};

export const pickAsciiType = (campus?: VtopCampus): AsciiArtType => {
  const hostname =
    typeof window !== 'undefined' ? window.location.hostname : '';
  const derived = isVtopHost(hostname) ? campusFromHost(hostname) : undefined;
  const stored =
    typeof localStorage !== 'undefined'
      ? localStorage.getItem('retop_last_campus') ||
        localStorage.getItem('retop_campus')
      : undefined;
  const effective: VtopCampus | undefined =
    campus ||
    derived ||
    (stored === 'chennai' || stored === 'vitap' || stored === 'bhopal'
      ? (stored as VtopCampus)
      : undefined);

  const artTypes = asciiTypesForCampus(effective);
  const lastArt =
    typeof localStorage !== 'undefined'
      ? localStorage.getItem('retop_last_ascii_art') || ''
      : '';
  const availableArts = artTypes.filter((type) => type !== lastArt);
  const picked = availableArts.length
    ? availableArts[Math.floor(Math.random() * availableArts.length)]
    : artTypes[Math.floor(Math.random() * artTypes.length)];

  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('retop_last_ascii_art', picked);
  }
  return picked;
};

const asciiCache = new Map<AsciiArtType, string>();

const trimAsciiArt = (raw: string): string => {
  const lines = raw.replace(/\r/g, '').split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (!lines.length) return '';

  const minIndent = lines.reduce((min, line) => {
    if (!line.trim()) return min;
    const lead = line.length - line.trimStart().length;
    return Math.min(min, lead);
  }, Infinity);
  const indent = Number.isFinite(minIndent) ? minIndent : 0;

  return lines.map((line) => line.slice(indent).trimEnd()).join('\n');
};

export const loadAsciiArt = async (type: AsciiArtType): Promise<string> => {
  if (asciiCache.has(type)) {
    return asciiCache.get(type)!;
  }
  const filename = `assets/ascii_${type.toLowerCase()}.txt`;
  const candidates: string[] = [];

  try {
    candidates.push(getExtUrl(`dist/${filename}`));
    candidates.push(getExtUrl(filename));
  } catch {}

  candidates.push(`./${filename}`);
  candidates.push(`/${filename}`);
  candidates.push(filename);
  candidates.push(`../${filename}`);

  for (const url of candidates) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/html')) continue;
      const text = trimAsciiArt(await res.text());
      if (
        !text ||
        text.trim().startsWith('<!doctype') ||
        text.trim().startsWith('<html') ||
        text.trim().startsWith('<head') ||
        text.trim().startsWith('<body') ||
        text.trim().startsWith('<script')
      ) {
        continue;
      }
      asciiCache.set(type, text);
      return text;
    } catch {}
  }

  console.warn(`[retop] Failed to load ASCII art for ${type}`);
  return '';
};

export const runAsciiSparkAnimation = (
  pre: HTMLPreElement,
  asciiArt: string,
  onComplete?: () => void,
): (() => void) => {
  if (!pre || !asciiArt) return () => {};

  const lines = asciiArt.split('\n');
  const H = lines.length;
  if (H === 0) {
    pre.textContent = asciiArt;
    return () => {};
  }

  // Pre-calculate blank lines to preserve exact width and spacing
  const blankLines = lines.map((line) => line.replace(/\S/g, ' '));

  // Start with empty canvas
  pre.textContent = blankLines.join('\n');

  // Total duration ~1.5s with 25ms steps (60 frames)
  const totalDuration = 1500;
  const intervalMs = 25;
  const totalSteps = Math.round(totalDuration / intervalMs);
  let step = 0;
  let interval: ReturnType<typeof setInterval> | null = null;

  // Natural ease-out: fires briskly from ground and decelerates smoothly at the roofline
  const easeOut = (t: number): number => {
    return 1 - Math.pow(1 - t, 2.5);
  };

  const cleanup = () => {
    if (interval) {
      clearInterval(interval);
      interval = null;
    }
  };

  interval = setInterval(() => {
    step++;
    const t = Math.min(1, step / totalSteps);
    const progress = easeOut(t);

    // Bottom-up: beamLine sweeps from H down to -6 so the trailing glow sweeps cleanly off top
    const beamLine = Math.round((1 - progress) * (H + 7)) - 6;

    if (step >= totalSteps || beamLine < -5) {
      cleanup();
      pre.textContent = asciiArt;
      if (onComplete) onComplete();
      return;
    }

    let html = '';
    for (let y = 0; y < H; y++) {
      if (y > beamLine + 5) {
        // Below trail: already etched baseline characters
        html += lines[y] + '\n';
      } else if (y === beamLine || y === beamLine + 1) {
        // Leading laser front: intense pure white neon spark
        html += `<span class="retop-ascii-spark">${lines[y]}</span>\n`;
      } else if (y === beamLine + 2 || y === beamLine + 3) {
        // Sustained white glow zone (lingering white glow)
        html += `<span class="retop-ascii-glow">${lines[y]}</span>\n`;
      } else if (y === beamLine + 4 || y === beamLine + 5) {
        // Cooling phosphor tail
        html += `<span class="retop-ascii-trail">${lines[y]}</span>\n`;
      } else {
        // Above beam: not yet scanned / dark
        html += blankLines[y] + '\n';
      }
    }
    pre.innerHTML = html.slice(0, -1);
  }, intervalMs);

  return cleanup;
};

export const AsciiPanel: React.FC<{
  campus?: VtopCampus;
  scale?: number;
  align?: 'right' | 'center';
}> = ({ campus, scale = 1, align = 'right' }) => {
  const preRef = useRef<HTMLPreElement>(null);
  const [pickedType, setPickedType] = useState<AsciiArtType>(() =>
    pickAsciiType(campus),
  );
  const [art, setArt] = useState<string>('');

  useEffect(() => {
    const newType = pickAsciiType(campus);
    setPickedType(newType);
    loadAsciiArt(newType).then(setArt);
  }, [campus]);

  const { fontSize, lineH, marginRight } = getAsciiConfig(pickedType);

  useEffect(() => {
    const pre = preRef.current;
    const parent = pre?.parentElement;
    if (!pre || !parent || !art) return;

    const apply = () => {
      // Measure at a safe 10px base font with transform cleared so browser
      // min-font-size rules (e.g. Linux Firefox) never distort the natural size
      // or push the monument outside its container.
      pre.style.setProperty('transform', 'none', 'important');
      pre.style.setProperty('font-size', '10px', 'important');
      pre.style.setProperty(
        'line-height',
        lineH === '9.2px' ? '9.2px' : '10px',
        'important',
      );
      pre.style.setProperty('letter-spacing', '0px', 'important');
      pre.style.setProperty('margin', '0px', 'important');
      pre.style.setProperty('width', 'max-content', 'important');
      pre.style.setProperty('max-width', 'none', 'important');
      pre.style.setProperty('position', 'absolute', 'important');
      pre.style.setProperty('bottom', '0px', 'important');

      const rect = pre.getBoundingClientRect();
      const natW = Math.max(1, pre.scrollWidth || rect.width);
      const natH = Math.max(1, pre.scrollHeight || rect.height);
      const maxW = Math.max(1, parent.clientWidth);
      const rawMaxH = Math.max(
        1,
        parent.clientHeight || Math.round(window.innerHeight * 0.62),
      );
      // Keep tall square monuments balanced next to wide campus skylines.
      const maxH =
        window.innerWidth >= 1024
          ? Math.min(rawMaxH, Math.round(maxW * 0.62))
          : rawMaxH;
      const fitScale = Math.min(maxW / natW, maxH / natH) * Math.min(1, scale);
      const centered = align === 'center' || window.innerWidth < 1024;

      if (centered) {
        pre.style.setProperty('left', '50%', 'important');
        pre.style.removeProperty('right');
        pre.style.setProperty('transform-origin', 'center bottom', 'important');
        pre.style.setProperty(
          'transform',
          `translateX(-50%) scale(${fitScale})`,
          'important',
        );
      } else {
        pre.style.setProperty('right', '0px', 'important');
        pre.style.removeProperty('left');
        pre.style.setProperty('transform-origin', 'right bottom', 'important');
        pre.style.setProperty('transform', `scale(${fitScale})`, 'important');
      }
    };

    apply();
    const raf = requestAnimationFrame(apply);
    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null;
    ro?.observe(parent);
    window.addEventListener('resize', apply);
    try {
      (document as any).fonts?.ready?.then(apply);
    } catch {}
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', apply);
    };
  }, [art, fontSize, lineH, marginRight, scale, align]);

  useEffect(() => {
    const pre = preRef.current;
    if (!pre || !art) return;

    // Never replay the reveal on a re-mount: keep the finished art on screen.
    const key = `retop_ascii_animated_${pickedType}`;
    let already = false;
    try {
      already = sessionStorage.getItem(key) === '1';
    } catch {}

    if (already) {
      pre.textContent = art;
      return;
    }

    return runAsciiSparkAnimation(pre, art, () => {
      try {
        sessionStorage.setItem(key, '1');
      } catch {}
    });
  }, [art, pickedType]);

  return React.createElement('pre', {
    ref: preRef,
    id: 'retop-ascii-art',
    style: {
      fontFamily: "'Courier New', Courier, monospace",
      fontSize: '10px',
      lineHeight: '10px',
      letterSpacing: '0px',
      textAlign: 'left',
      margin: 0,
      marginRight: '0px',
      padding: 0,
      whiteSpace: 'pre',
      overflow: 'visible',
      width: 'max-content',
      userSelect: 'none',
      pointerEvents: 'none',
    },
  });
};
