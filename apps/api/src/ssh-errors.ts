import type { ZodType } from 'zod';

// Pure helpers (no configuration needed), so they can be tested on their own.

/** Turns whatever the device printed to its error stream into a message an administrator can act on. */
export function emptyOutputMessage(stderr: string): string {
  const e = stderr.replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (/not recognized|not found|no such file/i.test(e) && /\b(metrics|inventory)\b/i.test(e)) {
    return 'The key is accepted, but it is not restricted to the collector: the device tried to run the word "metrics" as a command. The authorized_keys line must start with command="..." exactly as Pulseboard shows it. Re-run the setup script, or paste the whole line again.';
  }
  if (e) return `The collector on the device failed and said: ${e}`;
  return 'The device returned nothing and gave no error. Check that authorized_keys forces the Pulseboard collector command for this key, then run the collector by hand on the device to see what it prints.';
}

export function parseDoc<T>(schema: ZodType<T>, text: string, stderr = ''): T {
  if (!text.trim()) throw new Error(emptyOutputMessage(stderr));
  try { return schema.parse(JSON.parse(text)); }
  catch { throw new Error(`The collector returned unexpected data. Make sure the collector script on the device is the one that came with this version of Pulseboard.${stderr.trim() ? ` The device also said: ${emptyOutputMessage(stderr).replace(/^The collector on the device failed and said: /, '')}` : ''}`); }
}
