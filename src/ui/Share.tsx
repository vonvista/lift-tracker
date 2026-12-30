import { useEffect, useRef, useState } from 'react';
import type { Unit } from '../lib/data';
import { formatDay } from '../lib/dates';
import type { Summary } from '../lib/share';
import { errorMessage, formatNumber } from './common';

/** The size of an Instagram story. */
const WIDTH = 1080;
const HEIGHT = 1920;
const EDGE = 72;
/** Instagram covers the very top and bottom with its own buttons. */
const BOTTOM = HEIGHT - 220;
const LINE = 112;
const MAX_LINES = 6;

const FONT = "'Share Tech Mono', monospace";
const INK = '#111115';
const CREAM = '#f2f0e4';
const GREIGE = '#aeada4';
const SLATE = '#516285';

interface Workout {
  day: string;
  unit: Unit;
  summary: Summary;
}

/** Shortens text to fit, ending in an ellipsis. */
function fit(context: CanvasRenderingContext2D, text: string, width: number) {
  if (context.measureText(text).width <= width) return text;
  let cut = text;
  while (cut && context.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
  return `${cut}…`;
}

function draw(context: CanvasRenderingContext2D, photo: ImageBitmap | null, { day, unit, summary }: Workout) {
  context.fillStyle = INK;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  const shown = summary.lines.slice(0, MAX_LINES);
  const extra = summary.lines.length - shown.length;
  const top = BOTTOM - shown.length * LINE - (extra > 0 ? 64 : 0) - 330;

  if (photo) {
    // Fills the frame, cropping whichever side is too long.
    const scale = Math.max(WIDTH / photo.width, HEIGHT / photo.height);
    const width = photo.width * scale;
    const height = photo.height * scale;
    context.drawImage(photo, (WIDTH - width) / 2, (HEIGHT - height) / 2, width, height);
    // Darkened behind the text, so that it reads over any photo.
    const shade = context.createLinearGradient(0, top - 320, 0, HEIGHT);
    shade.addColorStop(0, 'rgba(17, 17, 21, 0)');
    shade.addColorStop(0.3, 'rgba(17, 17, 21, 0.82)');
    shade.addColorStop(1, 'rgba(17, 17, 21, 0.94)');
    context.fillStyle = shade;
    context.fillRect(0, top - 320, WIDTH, HEIGHT - top + 320);
  }

  const write = (text: string, x: number, y: number, size: number, colour: string, align: CanvasTextAlign = 'left') => {
    context.font = `${size}px ${FONT}`;
    context.fillStyle = colour;
    context.textAlign = align;
    context.fillText(text, x, y);
  };

  context.fillStyle = SLATE;
  context.fillRect(EDGE, top - 44, 96, 10);
  write(formatDay(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase(), EDGE, top + 24, 40, GREIGE);

  write(formatNumber(summary.volume), EDGE, top + 176, 150, CREAM);
  write(`${unit.toUpperCase()} VOLUME · ${summary.sets} ${summary.sets === 1 ? 'SET' : 'SETS'}`, EDGE, top + 236, 36, GREIGE);

  let y = top + 330;
  for (const line of shown) {
    context.fillStyle = 'rgba(242, 240, 228, 0.18)';
    context.fillRect(EDGE, y - 4, WIDTH - EDGE * 2, 2);
    context.font = `46px ${FONT}`;
    const room = WIDTH - EDGE * 2 - (line.record ? 130 : 0);
    write(fit(context, line.name.toUpperCase(), room), EDGE, y + 52, 46, CREAM);
    write(line.figures, EDGE, y + 94, 32, GREIGE);
    if (line.record) {
      context.fillStyle = CREAM;
      context.fillRect(WIDTH - EDGE - 100, y + 18, 100, 52);
      write('PR', WIDTH - EDGE - 50, y + 57, 38, INK, 'center');
    }
    y += LINE;
  }
  if (extra > 0) write(`+ ${extra} MORE`, EDGE, y + 44, 36, GREIGE);

  write('LIFT TRACKER', WIDTH - EDGE, BOTTOM + 90, 34, GREIGE, 'right');
}

/** Puts a day's figures over a photo, to share. The photo never leaves the device. */
export function Share({ onClose, ...workout }: Workout & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  // Made ahead, because sharing has to start straight from the tap.
  const [image, setImage] = useState<File | null>(null);
  const [error, setError] = useState('');
  const { day, unit, summary } = workout;

  useEffect(() => dialog.current?.showModal(), []);

  useEffect(() => {
    let stale = false;
    setImage(null);
    const render = async () => {
      // The canvas would otherwise draw with a stand-in font.
      await document.fonts.load(`40px ${FONT}`).catch(() => []);
      const context = canvas.current?.getContext('2d');
      if (stale || !context) return;
      draw(context, photo, { day, unit, summary });
      canvas.current?.toBlob(
        (blob) => {
          if (!stale && blob) setImage(new File([blob], `lift-${day}.jpg`, { type: blob.type }));
        },
        'image/jpeg',
        0.92,
      );
    };
    void render();
    return () => {
      stale = true;
    };
  }, [photo, day, unit, summary]);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      setPhoto(await createImageBitmap(file));
    } catch {
      setError('That photo could not be opened. Try a JPEG or PNG.');
    }
  };

  const save = (file: File) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    // Not at once: some browsers read it after the click returns.
    window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  };

  const share = async () => {
    if (!image) return;
    setError('');
    if (!navigator.canShare?.({ files: [image] })) return save(image);
    try {
      await navigator.share({ files: [image] });
    } catch (caught) {
      // Closing the share menu is not a failure.
      if ((caught as Error).name !== 'AbortError') setError(errorMessage(caught));
    }
  };

  return (
    <dialog ref={dialog} className="share" aria-label="Share workout" onClose={onClose}>
      <canvas ref={canvas} width={WIDTH} height={HEIGHT} />
      {error && <p className="error">{error}</p>}
      <label className="file">
        {photo ? 'Change photo' : 'Add a photo'}
        <input type="file" accept="image/*" onChange={(e) => void choose(e.target.files?.[0])} />
      </label>
      <button type="button" className="primary" disabled={!image} onClick={() => void share()}>
        Share
      </button>
      <div className="row">
        <button type="button" disabled={!image} onClick={() => image && save(image)}>
          Save image
        </button>
        <button type="button" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </div>
    </dialog>
  );
}
