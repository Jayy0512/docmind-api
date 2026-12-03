/**
 * tests/crypto.test.js
 *
 * Unit tests for AES-256-GCM encryption/decryption in src/utils/crypto.js.
 */

const { encrypt, decrypt } = require('../src/utils/crypto.js');

test('encrypt / decrypt round trip returns original plaintext', () => {
  const secret = 'dummy-test-key-abcdefgh1234';
  const encrypted = encrypt(secret);

  expect(encrypted).toHaveProperty('ciphertext');
  expect(encrypted).toHaveProperty('iv');
  expect(encrypted).toHaveProperty('authTag');
  expect(encrypted.iv).toHaveLength(24); // 12 bytes = 24 hex chars

  const decrypted = decrypt(encrypted);
  expect(decrypted).toBe(secret);
});

test('two encryptions of the same text produce different IVs and ciphertexts', () => {
  const secret = 'dummy-test-key-abcdefgh1234';
  const first = encrypt(secret);
  const second = encrypt(secret);

  expect(first.iv).not.toBe(second.iv);
  expect(first.ciphertext).not.toBe(second.ciphertext);
});

test('tampered ciphertext fails to decrypt', () => {
  const encrypted = encrypt('dummy-test-key-abcdefgh1234');
  // Flip the first hex character of ciphertext
  const flipped = (encrypted.ciphertext[0] === 'a' ? 'b' : 'a') + encrypted.ciphertext.slice(1);

  expect(() => decrypt({ ...encrypted, ciphertext: flipped })).toThrow();
});

test('tampered authTag fails to decrypt', () => {
  const encrypted = encrypt('dummy-test-key-abcdefgh1234');
  const flippedTag = (encrypted.authTag[0] === 'a' ? 'b' : 'a') + encrypted.authTag.slice(1);

  expect(() => decrypt({ ...encrypted, authTag: flippedTag })).toThrow();
});
