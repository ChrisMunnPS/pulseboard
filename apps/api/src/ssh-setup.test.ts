import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { authorizedLine } from './sshkeys';
import { windowsSetupScript } from './ssh-setup';

const collector = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../collectors/collect.ps1'), 'utf8');
const line = authorizedLine('windows', 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIABC', 'my pc');

describe('windows setup script', () => {
  it('embeds the key line and the collector exactly, each in a literal here-string', () => {
    const s = windowsSetupScript({ name: 'my pc', username: 'cmunn', authorizedLine: line, collector });
    const blocks = [...s.matchAll(/= @'\n([\s\S]*?)\n'@/g)].map((m) => m[1]);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toBe(line);
    expect(blocks[1]).toBe(collector.replace(/\r\n/g, '\n').replace(/\n+$/, ''));
  });
  it('refuses text that could break out of the here-string, and unsafe usernames', () => {
    expect(() => windowsSetupScript({ name: 'x', username: "a'; Remove-Item *", authorizedLine: line, collector })).toThrow();
    expect(() => windowsSetupScript({ name: 'x', username: 'ok', authorizedLine: line + "\n'@\nCalc", collector })).toThrow();
  });
  it('is ASCII-only text with the safety checks in place', () => {
    const s = windowsSetupScript({ name: 'my pc', username: 'DOMAIN\\bob', authorizedLine: line, collector });
    expect(/^[\x00-\x7f]*$/.test(s)).toBe(true);
    expect(s).toContain("$user = 'DOMAIN\\bob'");
    expect(s).toContain('IsInRole');
    expect(s).toContain('/inheritance:r');
  });
});
