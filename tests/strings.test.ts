import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale, en, strings, tr } from '../src/strings';

afterEach(() => applyLocale('en-US', false));

describe('applyLocale', () => {
  it('picks Turkish for tr-TR and tr', () => {
    applyLocale('tr-TR', false);
    expect(strings.edit).toBe('Düzenle');
    applyLocale('TR', false);
    expect(strings.save).toBe('Kaydet');
  });

  it('English for en-US, de-DE and empty', () => {
    for (const lang of ['en-US', 'de-DE', '']) {
      applyLocale(lang, false);
      expect(strings.edit).toBe('Edit');
    }
  });

  it('every key has a Turkish value', () => {
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
  });

  it('tooltips say Cmd on mac, Ctrl elsewhere', () => {
    applyLocale('en-US', true);
    expect(strings.editTooltip).toBe('Edit (Cmd+E)');
    expect(strings.findTooltip).toBe('Find in document (Cmd+F)');
    applyLocale('tr', false);
    expect(strings.editTooltip).toBe('Düzenle (Ctrl+E)');
    expect(strings.outlineTooltip).toBe('Başlık panelini aç/kapat (Ctrl+Shift+L)');
  });
});

it('outline tooltip shows the new shortcut', () => {
  applyLocale('en-US', false);
  expect(strings.outlineTooltip).toBe('Toggle outline (Ctrl+Shift+L)');
  applyLocale('en-US', true);
  expect(strings.outlineTooltip).toBe('Toggle outline (Cmd+Shift+L)');
});
