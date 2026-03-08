import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import {
  exportAppStateJson,
  exportEncryptedAppState,
  importAppStateJson,
  importEncryptedAppState,
  initialState,
  loadSelectedPatientId,
  saveSelectedPatientId,
} from '../../src/services/mockApi';

if (!globalThis.btoa) {
  globalThis.btoa = (data: string) => Buffer.from(data, 'binary').toString('base64');
}
if (!globalThis.atob) {
  globalThis.atob = (data: string) => Buffer.from(data, 'base64').toString('binary');
}
if (!globalThis.crypto) {
  Object.defineProperty(globalThis, 'crypto', {
    value: webcrypto,
    configurable: true,
  });
}
if (!globalThis.window) {
  const store = new Map<string, string>();
  const localStorageMock = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: localStorageMock },
    configurable: true,
  });
}

async function run() {
  const json = exportAppStateJson(initialState);
  const restored = importAppStateJson(json);
  assert.equal(restored.patients.length, initialState.patients.length, 'JSON import/export should keep patients count');

  const password = 'StrongPass#2026';
  const encrypted = await exportEncryptedAppState(initialState, password);
  const decrypted = await importEncryptedAppState(encrypted, password);
  assert.equal(decrypted.messages.length, initialState.messages.length, 'Encrypted import/export should keep messages count');

  const tampered = encrypted.replace(/"checksumB64":\s*"[^"]+"/, '"checksumB64":"AAAA"');
  let checksumFailed = false;
  try {
    await importEncryptedAppState(tampered, password);
  } catch {
    checksumFailed = true;
  }
  assert.equal(checksumFailed, true, 'Tampered checksum must fail import');

  const legacy = {
    patients: initialState.patients,
    appointments: initialState.appointments,
    conversations: initialState.conversations,
    messages: initialState.messages,
  };
  const normalized = importAppStateJson(JSON.stringify(legacy));
  assert.equal(Array.isArray(normalized.auditLogs), true, 'Legacy import should inject auditLogs');
  assert.equal(Array.isArray(normalized.pendingOps), true, 'Legacy import should inject pendingOps');
  assert.equal(typeof normalized.system.readOnlyMode, 'boolean', 'Legacy import should inject system block');

  await saveSelectedPatientId('#MP-29381', 'qa@medpredict.test');
  const selected = await loadSelectedPatientId('qa@medpredict.test');
  assert.equal(selected, '#MP-29381', 'Selected patient id should be persisted per scope');
  await saveSelectedPatientId(null, 'qa@medpredict.test');
  const cleared = await loadSelectedPatientId('qa@medpredict.test');
  assert.equal(cleared, null, 'Selected patient id should be clearable');

  // eslint-disable-next-line no-console
  console.log('backupReplay tests passed');
}

run().catch((error) => {
  // eslint-disable-next-line no-console
  console.error(error);
  process.exit(1);
});
