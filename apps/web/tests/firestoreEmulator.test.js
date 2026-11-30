import assert from 'node:assert/strict';
import test from 'node:test';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import {
  connectFirestoreEmulator, deleteDoc, doc, getDocFromServer, getFirestore, setDoc, updateDoc,
} from 'firebase/firestore';

const workspaceId = 'demo-storm-nov2026';
const permissionDenied = { code: 'permission-denied' };

function createClient(name) {
  const app = initializeApp({ projectId: 'demo-claimbridge', apiKey: 'local-emulator-key' }, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return { app, auth, db };
}

test('Firestore enforces review, claim shape and workspace boundaries against actual SDK requests', { timeout: 20_000 }, async () => {
  const field = createClient('qa-field');
  const desk = createClient('qa-desk');
  const anonymous = createClient('qa-signed-out');
  const claimId = `qa_${crypto.randomUUID()}`;
  const fieldRef = doc(field.db, 'workspaces', workspaceId, 'claims', claimId);
  const deskRef = doc(desk.db, 'workspaces', workspaceId, 'claims', claimId);
  let created = false;
  try {
    const [{ user: fieldUser }, { user: deskUser }] = await Promise.all([
      signInAnonymously(field.auth),
      signInAnonymously(desk.auth),
    ]);
    assert.notEqual(fieldUser.uid, deskUser.uid);
    const validClaim = {
      claimId,
      workspaceId,
      createdByUid: fieldUser.uid,
      sourcePlatform: 'ios',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sanitizedNote: 'Hail damaged the roof at [ADDRESS_1].',
      airlockVerified: true,
      encryptedPiiVault: {
        algorithm: 'AES-256-GCM',
        kdf: 'PBKDF2-HMAC-SHA256',
        iterations: 100_000,
        saltB64: 'AAECAwQFBgcICQoLDA0ODw==',
        ivB64: 'EBESExQVFhcYGRob',
        ciphertextB64: 'Nganv5g1E18JgjOsrXMydZvg/Re1NkUTkVDEu6LT/LY=',
      },
      status: 'synced',
    };

    await assert.rejects(setDoc(fieldRef, { ...validClaim, airlockVerified: false }), permissionDenied);
    await assert.rejects(setDoc(fieldRef, { ...validClaim, rawNote: 'Synthetic placeholder' }), permissionDenied);
    await assert.rejects(setDoc(fieldRef, {
      ...validClaim,
      encryptedPiiVault: { ...validClaim.encryptedPiiVault, plaintextPii: 'Synthetic placeholder' },
    }), permissionDenied);
    await assert.rejects(setDoc(deskRef, validClaim), permissionDenied);
    await setDoc(fieldRef, validClaim);
    created = true;
    assert.equal((await getDocFromServer(deskRef)).data().sanitizedNote, validClaim.sanitizedNote);
    const signedOutRef = doc(anonymous.db, 'workspaces', workspaceId, 'claims', claimId);
    await assert.rejects(getDocFromServer(signedOutRef), permissionDenied);
    const privateWorkspaceRef = doc(desk.db, 'workspaces', 'qa-private', 'claims', claimId);
    await assert.rejects(getDocFromServer(privateWorkspaceRef), permissionDenied);
    await assert.rejects(updateDoc(deskRef, { createdByUid: deskUser.uid }), permissionDenied);
  } finally {
    try {
      if (created) await deleteDoc(fieldRef);
    } finally {
      await Promise.all([field, desk, anonymous].map(({ app }) => deleteApp(app)));
    }
  }
});
