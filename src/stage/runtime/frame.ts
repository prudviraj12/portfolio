/** Values refreshed once per rendered frame, before any scene code runs. */
export const frameInfo = {
  /** Seconds since the page opened. */
  time: 0,
  /** Clamped seconds since the previous rendered frame. */
  dt: 1 / 60,
  /** 1 while the visitor is around, easing to 0 when everything comes to rest without them. */
  life: 1,
  /** World units per CSS pixel on the plane z = 0, where anchored content lives. */
  unitsPerPixel: 0.0038,
  width: 0,
  height: 0,
};

export const CAMERA = { fov: 24, distance: 8 } as const;
