import { describe, expect, it } from 'vitest';
import { emptyOutputMessage } from './ssh-errors';

describe('emptyOutputMessage', () => {
  it('spots a key that is not restricted to the collector (Windows and Linux wording)', () => {
    expect(emptyOutputMessage("'metrics' is not recognized as an internal or external command,\r\noperable program or batch file.")).toMatch(/not restricted to the collector/);
    expect(emptyOutputMessage('sh: 1: metrics: not found')).toMatch(/not restricted to the collector/);
  });
  it('passes on the device\'s own error, cleaned and shortened', () => {
    const m = emptyOutputMessage("The argument 'C:\\ProgramData\\Pulseboard\\collect.ps1' is not recognized as the name of a script file.\r\n".repeat(20));
    expect(m).toMatch(/^The collector on the device failed and said: The argument/);
    expect(m.length).toBeLessThan(420);
  });
  it('still says something useful when there is no error text', () => {
    expect(emptyOutputMessage('')).toMatch(/gave no error/);
  });
});
