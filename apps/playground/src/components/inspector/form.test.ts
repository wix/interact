// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { mountForm, type FieldSpec } from './form';

afterEach(() => {
  document.body.innerHTML = '';
});

function specs(help: string): FieldSpec[] {
  return [
    { type: 'text', key: 'container', label: 'Container', help },
    {
      type: 'select',
      key: 'aria',
      label: 'Aria',
      options: ['auto', 'none'].map((v) => ({ value: v, label: v })),
    },
    { type: 'number', key: 'delay', label: 'Delay', help },
    {
      type: 'checklist',
      key: 'type',
      label: 'Type',
      options: ['chars', 'words'].map((v) => ({ value: v, label: v })),
    },
  ];
}

describe('mountForm rebuild', () => {
  it.each([
    ['text', 'container', 'input', '.caption'],
    ['select', 'aria', 'select', 'none'],
    ['number', 'delay', 'input', '120'],
  ])(
    'keeps focus on a %s field and shows its new value when new help text rebuilds the form',
    (_type, key, tag, expected) => {
      const host = document.body.appendChild(document.createElement('div'));
      const ctx = { onChange: () => {} };
      mountForm(host, specs('before'), {
        ...ctx,
        values: { container: '.title', aria: 'auto', delay: 0, type: ['chars'] },
      });
      host.querySelector<HTMLElement>(`.field[data-key="${key}"] ${tag}`)!.focus();

      mountForm(host, specs('after'), {
        ...ctx,
        values: { container: '.caption', aria: 'none', delay: 120, type: ['chars', 'words'] },
      });
      const focused = document.activeElement as HTMLInputElement;
      expect(focused.closest<HTMLElement>('.field')?.dataset.key).toBe(key);
      expect(focused.value).toBe(expected);
      expect(host.textContent).toContain('after');
    },
  );

  it('keeps focus on the same checklist box', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const ctx = { onChange: () => {} };
    mountForm(host, specs('before'), { ...ctx, values: { type: ['chars'] } });
    host.querySelector<HTMLInputElement>('input[value="words"]')!.focus();
    mountForm(host, specs('after'), { ...ctx, values: { type: ['chars', 'words'] } });
    const focused = document.activeElement as HTMLInputElement;
    expect([focused.value, focused.checked]).toEqual(['words', true]);
  });
});
