import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Unit } from '../lib/data';
import { formatDay } from '../lib/dates';
import { adjust, MAX_ZOOM, minZoom, place, START, type View } from '../lib/frame';
import type { Summary } from '../lib/share';
import { errorMessage, formatNumber } from './common';

/** The size of an Instagram story. */
const WIDTH = 1080;
const HEIGHT = 1920;
const FRAME = { width: WIDTH, height: HEIGHT };
const EDGE = 72;
/** Instagram covers the very top and bottom with its own buttons. */
const BOTTOM = HEIGHT - 220;

const MAX_RECORDS = 3;

const FONT = "'Share Tech Mono', monospace";
const INK = '#111115';
const CREAM = '#f2f0e4';

interface Workout {
  day: string;
  unit: Unit;
  summary: Summary;
}

/** Splits text on its separators into lines that fit. */
function wrap(context: CanvasRenderingContext2D, parts: string[], width: number) {
  const lines: string[] = [];
  for (const part of parts) {
    const last = lines.at(-1);
    const joined = last ? `${last} · ${part}` : part;
    if (last && context.measureText(joined).width <= width) lines[lines.length - 1] = joined;
    else lines.push(part);
  }
  return lines;
}

/** The photo, with the workout summed up in text written straight over it. */
function draw(context: CanvasRenderingContext2D, photo: ImageBitmap | null, view: View, { day, unit, summary }: Workout) {
  context.shadowColor = 'transparent';
  context.fillStyle = INK;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  if (photo) {
    const { x, y, width, height } = place(photo, FRAME, view);
    context.drawImage(photo, x, y, width, height);
    // Dimmed a little, all over, so that the text stands out.
    context.fillStyle = 'rgba(0, 0, 0, 0.2)';
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }

  // A soft shadow keeps the text readable over a bright photo, without covering any of it.
  context.shadowColor = 'rgba(0, 0, 0, 0.75)';
  context.shadowBlur = 16;
  context.shadowOffsetY = 2;
  const write = (text: string, x: number, y: number, size: number, align: CanvasTextAlign = 'left') => {
    context.font = `${size}px ${FONT}`;
    context.fillStyle = CREAM;
    context.textAlign = align;
    context.fillText(text, x, y, WIDTH - EDGE * 2);
  };

  const records = summary.lines.filter((line) => line.record);
  const shown = records.slice(0, MAX_RECORDS);
  context.font = `30px ${FONT}`;
  const muscles = wrap(context, summary.muscles.map((m) => m.toUpperCase()), WIDTH - EDGE * 2);

  // Laid out upwards from the bottom, so that it takes only the room it needs.
  let y = BOTTOM;
  for (const line of [...shown].reverse()) {
    write(`PR  ${line.name.toUpperCase()} · ${line.figures}`, EDGE, y, 30);
    y -= 42;
  }
  for (const line of [...muscles].reverse()) {
    write(line, EDGE, y, 30);
    y -= 42;
  }

  const figures: [string, number][] = [
    ['SETS', summary.sets],
    ['EXERCISES', summary.lines.length],
    [records.length === 1 ? 'PR' : 'PRS', records.length],
  ];
  figures.forEach(([label, value], i) => {
    write(String(value), EDGE + i * 230, y - 34, 56);
    write(label, EDGE + i * 230, y, 26);
  });
  y -= 122;

  const volume = formatNumber(summary.volume);
  write(volume, EDGE, y, 110);
  context.font = `110px ${FONT}`;
  write(`${unit.toUpperCase()} VOLUME`, EDGE + context.measureText(volume).width + 16, y, 30);
  write(formatDay(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase(), EDGE, y - 112, 32);
  write('LIFT TRACKER', WIDTH - EDGE, y - 112, 32, 'right');
}

/** Puts a day's figures over a photo, to share. The photo never leaves the device. */
export function Share({ onClose, ...workout }: Workout & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  // Made ahead, because sharing has to start straight from the tap.
  const [image, setImage] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState(START);
  const [ready, setReady] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const { day, unit, summary } = workout;

  useEffect(() => dialog.current?.showModal(), []);

  // The canvas would otherwise draw with a stand-in font.
  useEffect(() => {
    void document.fonts
      .load(`40px ${FONT}`)
      .catch(() => [])
      .then(() => setReady(true));
  }, []);

  useEffect(() => {
    setImage(null);
    const context = canvas.current?.getContext('2d');
    if (!ready || !context) return;
    draw(context, photo, view, { day, unit, summary });
    let stale = false;
    // Encoding is slow, so wait until the photo has stopped moving.
    const timer = window.setTimeout(() => {
      canvas.current?.toBlob(
        (blob) => {
          if (!stale && blob) setImage(new File([blob], `lift-${day}.jpg`, { type: blob.type }));
        },
        'image/jpeg',
        0.92,
      );
    }, 250);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [ready, photo, view, day, unit, summary]);

  const move = (change: { factor?: number; dx?: number; dy?: number }) => {
    if (photo) setView((v) => adjust(v, photo, FRAME, change));
  };

  /** One finger drags; two also zoom, by how far apart they move. */
  const drag = (event: PointerEvent<HTMLCanvasElement>) => {
    const from = pointers.current.get(event.pointerId);
    if (!from) return;
    const to = { x: event.clientX, y: event.clientY };
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, to);
    // From pixels on screen to pixels of the image.
    const scale = WIDTH / event.currentTarget.getBoundingClientRect().width;
    const share = other ? 2 : 1;
    const before = other ? Math.hypot(from.x - other.x, from.y - other.y) : 0;
    const factor = other && before ? Math.hypot(to.x - other.x, to.y - other.y) / before : 1;
    move({ factor, dx: ((to.x - from.x) * scale) / share, dy: ((to.y - from.y) * scale) / share });
  };

  const lift = (event: PointerEvent) => pointers.current.delete(event.pointerId);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      setPhoto(await createImageBitmap(file));
      setView(START);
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
      <canvas
        ref={canvas}
        width={WIDTH}
        height={HEIGHT}
        className={photo ? 'movable' : undefined}
        onPointerDown={(event) => {
          if (!photo) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        }}
        onPointerMove={drag}
        onPointerUp={lift}
        onPointerCancel={lift}
      />
      {photo && (
        <>
          <p className="hint">Drag to move. Pinch or use the slider to zoom.</p>
          <div className="row">
            <input
              type="range"
              aria-label="Zoom"
              min={minZoom(photo, FRAME)}
              max={MAX_ZOOM}
              step="any"
              value={view.zoom}
              onChange={(e) => move({ factor: Number(e.target.value) / view.zoom })}
            />
            <button type="button" onClick={() => setView(START)}>
              Reset
            </button>
          </div>
        </>
      )}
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
