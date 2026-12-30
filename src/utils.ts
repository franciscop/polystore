const times = /^(-?(?:\d+\.?\d*|\d*\.?\d+)(?:e[-+]?\d+)?)\s*([\p{L}]*)$/iu;

// Seconds per unit. No prototype, so "1 constructor" is not a unit
const units: Record<string, number> = Object.create(null);
units.millisecond = units.msec = units.ms = 0.001;
units.second = units.sec = units.s = units[""] = 1;
units.minute = units.min = units.m = units.s * 60;
units.hour = units.hr = units.h = units.m * 60;
units.day = units.d = units.h * 24;
units.week = units.wk = units.w = units.d * 7;
units.year = units.yr = units.y = units.d * 365.25;
units.month = units.b = units.y / 12;

// Human durations ("5min", "1 hour") into seconds, null if it's not one
export function parse(str: string | number | null | undefined): number | null {
  if (str === null || str === undefined) return null;
  if (typeof str === "number") return str;
  if (typeof str !== "string") {
    throw new Error(`Not a string: ${str} (${typeof str})`);
  }
  // ignore commas/placeholders
  const cleaned = str.trim().toLowerCase().replace(/[,_]/g, "");
  const [, value, unit] = times.exec(cleaned) || [];
  if (value === undefined || unit === undefined) return null;
  const seconds = units[unit] ?? units[unit.replace(/s$/, "")];
  if (seconds === undefined) return null;
  return Math.round(seconds * parseFloat(value) * 1000) / 1000;
}

// "nanoid" imported manually
// Something about improved GZIP performance with this string
const urlAlphabet =
  "useandom26T198340PX75pxJACKVERYMINDBUSHWOLFGQZbfghjklqvwyzrict";

export function createId(): string {
  let size = 24;
  let id = "";
  let bytes = crypto.getRandomValues(new Uint8Array(size));
  while (size--) {
    // Using the bitwise AND operator to "cap" the value of
    // the random byte from 255 to 63, in that way we can make sure
    // that the value will be a valid index for the "chars" string.
    id += urlAlphabet[bytes[size] & 61];
  }
  return id;
}

export function unix(expires: number | null): number | null {
  const now = new Date().getTime();
  return expires === null ? null : now + expires * 1000;
}
