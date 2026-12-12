import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8').replace(/\r\n/g, '\n');

// Returns the fenced markdown block that follows the given section heading in PLAN.md.
function planBlock(heading: string): string {
  const plan = read('docs/PLAN.md');
  const start = plan.indexOf(heading);
  if (start < 0) throw new Error(`Heading not found: ${heading}`);
  const open = plan.indexOf('```markdown\n', start);
  const bodyStart = open + '```markdown\n'.length;
  const close = plan.indexOf('\n```\n', bodyStart);
  return plan.slice(bodyStart, close + 1);
}

describe('guardrail files match docs/PLAN.md section 3 exactly', () => {
  it.each([
    ['CLAUDE.md', '**3.1 CLAUDE.md**'],
    ['.claude/commands/task.md', '**3.2 .claude/commands/task.md**'],
    ['.claude/commands/review-phase.md', '**3.3 .claude/commands/review-phase.md**'],
  ])('%s', (file, heading) => {
    expect(existsSync(resolve(root, file))).toBe(true);
    expect(read(file)).toBe(planBlock(heading));
  });

  it.each(['PROGRESS', 'QUESTIONS', 'DECISIONS', 'DEPENDENCIES'])('docs/%s.md exists', (name) => {
    expect(existsSync(resolve(root, `docs/${name}.md`))).toBe(true);
  });
});
