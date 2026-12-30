/** How a photo sits in a frame: zoom over just covering it, and offset from the middle. */
export interface View {
  zoom: number;
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export const MAX_ZOOM = 4;
export const START: View = { zoom: 1, x: 0, y: 0 };

const cover = (photo: Size, frame: Size) => Math.max(frame.width / photo.width, frame.height / photo.height);

/** The zoom at which all of the photo shows. */
export const minZoom = (photo: Size, frame: Size) =>
  Math.min(frame.width / photo.width, frame.height / photo.height) / cover(photo, frame);

/** Where to draw the photo. */
export function place(photo: Size, frame: Size, { zoom, x, y }: View) {
  const scale = cover(photo, frame) * zoom;
  const width = photo.width * scale;
  const height = photo.height * scale;
  return { x: (frame.width - width) / 2 + x, y: (frame.height - height) / 2 + y, width, height };
}

const limit = (value: number, from: number, to: number) => Math.min(to, Math.max(from, value));

/**
 * Moves and zooms, keeping the middle of the frame still while zooming. A photo larger than the
 * frame cannot leave a gap, and a smaller one cannot leave the frame.
 */
export function adjust(view: View, photo: Size, frame: Size, { factor = 1, dx = 0, dy = 0 }): View {
  const zoom = limit(view.zoom * factor, minZoom(photo, frame), MAX_ZOOM);
  const grown = zoom / view.zoom;
  const { width, height } = place(photo, frame, { zoom, x: 0, y: 0 });
  const roomX = Math.abs(width - frame.width) / 2;
  const roomY = Math.abs(height - frame.height) / 2;
  return { zoom, x: limit(view.x * grown + dx, -roomX, roomX), y: limit(view.y * grown + dy, -roomY, roomY) };
}
