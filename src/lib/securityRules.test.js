import { expect, test } from 'bun:test';
import { privateStoragePath } from './storagePath.js';
import { csvCell } from './csvCell.js';

test('existing internal public links resolve only to their own bucket and origin', () => {
  expect(privateStoragePath('https://files.example/storage/v1/object/public/absence_documents/u/medical.pdf', 'absence_documents', 'https://files.example')).toBe('u/medical.pdf');
  expect(privateStoragePath('https://attacker.example/storage/v1/object/public/absence_documents/u/medical.pdf', 'absence_documents', 'https://files.example')).toBeNull();
  expect(privateStoragePath('https://files.example/storage/v1/object/public/other/u/medical.pdf', 'absence_documents', 'https://files.example')).toBeNull();
});
test('new private file paths are supported and traversal is rejected', () => {
  expect(privateStoragePath('u/medical.pdf', 'absence_documents', 'https://files.example')).toBe('u/medical.pdf');
  expect(privateStoragePath('../other.pdf', 'absence_documents', 'https://files.example')).toBeNull();
});
test('customer spreadsheet input cannot become an executable formula', () => {
  for (const prefix of ['=', '+', '-', '@', '\t=']) expect(csvCell(`${prefix}HYPERLINK("https://example.org")`)).toStartWith('"\'');
  expect(csvCell('Juan "Pérez"')).toBe('"Juan ""Pérez"""');
});