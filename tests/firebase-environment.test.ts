import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertFirestoreDatabaseForEnvironment,
  firebaseDeploymentEnvironment,
} from '../src/lib/firebase/database-id';

test('production is pinned to the default Firestore database', () => {
  assert.doesNotThrow(() => assertFirestoreDatabaseForEnvironment('production', '(default)'));
  assert.throws(
    () => assertFirestoreDatabaseForEnvironment('production', 'eatalyft_staging'),
    /Production must use/,
  );
});

test('staging refuses the production default database', () => {
  assert.doesNotThrow(() => assertFirestoreDatabaseForEnvironment('staging', 'eatalyft_staging'));
  assert.throws(
    () => assertFirestoreDatabaseForEnvironment('staging', '(default)'),
    /Staging must use a separately provisioned named database/,
  );
});

test('deployment environment is explicit and validated', () => {
  assert.equal(firebaseDeploymentEnvironment('staging', 'production'), 'staging');
  assert.equal(firebaseDeploymentEnvironment(undefined, 'production'), 'production');
  assert.equal(firebaseDeploymentEnvironment(undefined, 'development'), 'development');
  assert.throws(() => firebaseDeploymentEnvironment('preview', 'production'), /Unsupported/);
});
