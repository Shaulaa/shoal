const smooth = (t) => t * t * (3 - 2 * t);

/**
 * How much daylight there is at a time of day: 0 at night, 1 by day, with
 * smooth dawn and dusk ramps.
 *
 * @param {number} hours 0…24
 * @param {{ dawn: [number, number], dusk: [number, number] }} times start/end hours of each ramp
 */
export function daylightAt(hours, { dawn, dusk }) {
  if (hours < dawn[0] || hours >= dusk[1]) return 0;
  if (hours < dawn[1]) return smooth((hours - dawn[0]) / (dawn[1] - dawn[0]));
  if (hours < dusk[0]) return 1;
  return 1 - smooth((hours - dusk[0]) / (dusk[1] - dusk[0]));
}

/** The visitor's local time of day in hours (0…24). */
export function localHours(date = new Date()) {
  return date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
}
