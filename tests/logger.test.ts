import { describe, expect, it } from 'vitest';

import { ConsoleLogger, REDACTED, sanitize } from '../src/infra/logging/console-logger';

describe('ConsoleLogger redaction', () => {
  it('redacts sensitive keys at any depth', () => {
    const out = sanitize({
      password: 'hunter2',
      nested: { accessToken: 'abc', Cookie: 'sid=1', authorization: 'Bearer x', email: 'a@b.co' },
      answers: [{ answer: 'free text' }],
      safe: 'value',
    });
    expect(out).toEqual({
      password: REDACTED,
      nested: { accessToken: REDACTED, Cookie: REDACTED, authorization: REDACTED, email: REDACTED },
      answers: REDACTED,
      safe: 'value',
    });
  });

  it('masks emails and bearer tokens embedded in free text', () => {
    const out = sanitize({ note: 'user person@example.com sent Bearer abc.def.ghi' });
    expect(JSON.stringify(out)).not.toContain('person@example.com');
    expect(JSON.stringify(out)).not.toContain('abc.def.ghi');
  });

  it('writes JSON lines, respects level and merges child bindings', () => {
    const lines: string[] = [];
    const logger = new ConsoleLogger({ level: 'info', sink: (line) => lines.push(line), now: () => 0 });

    logger.debug('hidden');
    logger.child({ requestId: 'req-1' }).info('visible', { token: 'secret', count: 2 });

    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] ?? '{}')).toEqual({
      level: 'info',
      msg: 'visible',
      timestamp: '1970-01-01T00:00:00.000Z',
      requestId: 'req-1',
      token: REDACTED,
      count: 2,
    });
  });

  it('never throws when the sink fails', () => {
    const logger = new ConsoleLogger({
      sink: () => {
        throw new Error('sink down');
      },
    });
    expect(() => {
      logger.error('boom');
    }).not.toThrow();
  });
});
