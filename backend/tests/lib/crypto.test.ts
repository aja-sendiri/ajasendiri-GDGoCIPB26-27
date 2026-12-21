import { describe, expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';
import {
  decryptSecret,
  encryptSecret,
  parseEncryptionKey,
  safeTokenEqual,
  sha256Hex,
} from '../../src/lib/crypto.js';

const HEX_KEY = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';
const OTHER_HEX_KEY = 'ffeeddccbbaa99887766554433221100ffeeddccbbaa99887766554433221100';
const BASE64_KEY = randomBytes(32).toString('base64');

describe('crypto lib', () => {
  test('parseEncryptionKey accepts 64-char hex and canonical 32-byte base64', () => {
    const fromHex = parseEncryptionKey(HEX_KEY);
    expect(fromHex.length).toBe(32);

    const fromBase64 = parseEncryptionKey(BASE64_KEY);
    expect(fromBase64.length).toBe(32);
    expect(fromBase64.toString('base64')).toBe(BASE64_KEY);
  });

  test('parseEncryptionKey rejects invalid keys', () => {
    const bytes32 = Buffer.alloc(32, 0xaa);
    const canonical = bytes32.toString('base64');
    const nonCanonicalPadding = `${canonical.slice(0, -2)}B=`;

    expect(() => parseEncryptionKey('')).toThrow();
    expect(() => parseEncryptionKey('abcd')).toThrow();
    expect(() => parseEncryptionKey('z'.repeat(64))).toThrow();
    expect(() => parseEncryptionKey(randomBytes(31).toString('base64'))).toThrow();
    expect(() => parseEncryptionKey(canonical.slice(0, -1))).toThrow();
    expect(() => parseEncryptionKey(nonCanonicalPadding)).toThrow();
  });

  test('encryptSecret and decryptSecret round-trip with hex and base64 keys', () => {
    const samples = ['', 'hello world', 'token-rahasia-🔐-123', 'a'.repeat(512)];

    for (const sample of samples) {
      const encryptedHex = encryptSecret(sample, HEX_KEY);
      expect(encryptedHex.split(':').length).toBe(4);
      expect(encryptedHex.startsWith('v1:')).toBe(true);
      expect(decryptSecret(encryptedHex, HEX_KEY)).toBe(sample);

      const encryptedBase64 = encryptSecret(sample, BASE64_KEY);
      expect(decryptSecret(encryptedBase64, BASE64_KEY)).toBe(sample);
    }
  });

  test('encryptSecret uses a random IV for every call', () => {
    const first = encryptSecret('same-plaintext', HEX_KEY);
    const second = encryptSecret('same-plaintext', HEX_KEY);
    expect(first).not.toBe(second);
    expect(first.split(':')[1]).not.toBe(second.split(':')[1]);
  });

  test('decryptSecret rejects tampered data, wrong keys, and malformed payloads', () => {
    const encoded = encryptSecret('sensitive-value', HEX_KEY);
    const parts = encoded.split(':');
    const iv = parts[1] ?? '';
    const tag = parts[2] ?? '';
    const cipher = parts[3] ?? '';

    const flipFirstChar = (value: string): string => {
      const first = value.charAt(0);
      const replacement = first === 'A' ? 'B' : 'A';
      return `${replacement}${value.slice(1)}`;
    };

    expect(() => decryptSecret(encoded, OTHER_HEX_KEY)).toThrow();
    expect(() => decryptSecret(`v1:${iv}:${flipFirstChar(tag)}:${cipher}`, HEX_KEY)).toThrow();
    expect(() => decryptSecret(`v1:${iv}:${tag}:${flipFirstChar(cipher)}`, HEX_KEY)).toThrow();
    expect(() => decryptSecret(`v1:${flipFirstChar(iv)}:${tag}:${cipher}`, HEX_KEY)).toThrow();
    expect(() => decryptSecret(`v2:${iv}:${tag}:${cipher}`, HEX_KEY)).toThrow();
    expect(() => decryptSecret(`v1:${iv}:${tag}`, HEX_KEY)).toThrow();
    expect(() => decryptSecret(`v1:${iv}:${tag}:${cipher}:extra`, HEX_KEY)).toThrow();
    expect(() => decryptSecret(`v1:abc:${tag}:${cipher}`, HEX_KEY)).toThrow();
    expect(() => decryptSecret(`v1:${iv}:abc:${cipher}`, HEX_KEY)).toThrow();
    expect(() => decryptSecret(`v1:${iv}+:${tag}:${cipher}`, HEX_KEY)).toThrow();
    expect(() => decryptSecret(`v1:${iv}:${tag}:${cipher}=`, HEX_KEY)).toThrow();
    expect(() => decryptSecret(encoded, '')).toThrow();
  });

  test('sha256Hex returns deterministic SHA-256 hex digest', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(sha256Hex('abc')).toBe(sha256Hex('abc'));
    expect(sha256Hex('abc')).not.toBe(sha256Hex('abd'));
  });

  test('safeTokenEqual compares values accurately across lengths', () => {
    expect(safeTokenEqual('', '')).toBe(true);
    expect(safeTokenEqual('secret-token-123', 'secret-token-123')).toBe(true);
    expect(safeTokenEqual('secret-token-123', 'secret-token-124')).toBe(false);
    expect(safeTokenEqual('short', 'much-longer-token')).toBe(false);
  });
});
