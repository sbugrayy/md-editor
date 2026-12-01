import { expect, it } from 'vitest';
import { githubSlug } from '../../src/markdown/slug';

it('slugifies like GitHub', () => {
  expect(githubSlug('Hello, World!')).toBe('hello-world');
});

it('keeps unicode letters', () => {
  expect(githubSlug('Çok Güzel Başlık')).toBe('çok-güzel-başlık');
});
