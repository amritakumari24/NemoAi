import assert from 'node:assert/strict';
import test from 'node:test';
import { loadEnvironment } from '../config/env.js';

const baseEnvironment = {
  MONGODB_URI: 'mongodb+srv://cluster.example.test/nemoai',
  AUTH_JWT_SECRET: 'this-is-a-test-signing-secret-at-least-32-chars',
};

test('environment accepts Atlas and local MongoDB URIs with Mongo-backed auth', () => {
  assert.equal(loadEnvironment(baseEnvironment).MONGODB_URI, baseEnvironment.MONGODB_URI);
  assert.equal(loadEnvironment({ ...baseEnvironment, MONGODB_URI: 'mongodb://127.0.0.1:27017/nemoai' }).MONGODB_URI, 'mongodb://127.0.0.1:27017/nemoai');
});

test('environment rejects non-Mongo URIs and weak auth signing secrets', () => {
  assert.throws(() => loadEnvironment({ ...baseEnvironment, MONGODB_URI: 'postgresql://localhost/nemoai' }));
  assert.throws(() => loadEnvironment({ ...baseEnvironment, AUTH_JWT_SECRET: 'short' }));
});
