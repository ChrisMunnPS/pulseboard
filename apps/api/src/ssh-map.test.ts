import { describe, expect, it } from 'vitest';
import { Metrics } from './collector-schema';
import { fromMetrics } from './ssh-map';

const base = { schema: 1, hostname: 'PC', os: 'Windows 11', uptimeS: 100, cpu: { model: 'x', loadPct: 23, perCore: [] as number[] }, memory: { totalBytes: 100, usedBytes: 50 },
  volumes: [{ mount: 'C:', label: 'OS', fs: 'NTFS', sizeBytes: 100, freeBytes: 40 }], network: [], processes: [], services: [] };

describe('collector metrics', () => {
  it('carries the collector\'s notes through, so limited data is visible', () => {
    const m = fromMetrics(Metrics.parse({ ...base, notes: ['Performance counters are not available to this user.'] }));
    expect(m.notes).toEqual(['Performance counters are not available to this user.']);
    expect(m.cpu).toBe(23);
    expect(m.cores).toEqual([]);
    expect(m.memory).toBe(50);
    expect(m.disk).toBe(60);
  });
  it('treats a collector that sends no notes (an older script) as having none', () => {
    expect(fromMetrics(Metrics.parse(base)).notes).toEqual([]);
  });
  it('rejects oversized or malformed documents', () => {
    expect(() => Metrics.parse({ ...base, notes: Array(11).fill('x') })).toThrow();
    expect(() => Metrics.parse({ ...base, schema: 2 })).toThrow();
  });
});
