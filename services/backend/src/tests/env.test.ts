import assert from 'node:assert/strict';
import test from 'node:test';
import { loadEnvironment } from '../config/env.js';

test('environment accepts Atlas and local MongoDB URIs', () => {
  const baseEnvironment = {
    SUPABASE_URL: 'https://nemo-test.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  };

  assert.equal(
    loadEnvironment({
      ...baseEnvironment,
      MONGODB_URI: 'mongodb+srv://cluster.example.test/nemoai',
    }).MONGODB_URI,
    'mongodb+srv://cluster.example.test/nemoai',
  );
  assert.equal(
    loadEnvironment({
      ...baseEnvironment,
      MONGODB_URI: 'mongodb://127.0.0.1:27017/nemoai',
    }).MONGODB_URI,
    'mongodb://127.0.0.1:27017/nemoai',
  );
});

test('environment rejects PostgreSQL URIs and missing Supabase configuration', () => {
  assert.throws(() =>
    loadEnvironment({
      SUPABASE_URL: 'not-a-url',
      SUPABASE_PUBLISHABLE_KEY: '',
      MONGODB_URI: 'postgresql://localhost/nemoai',
    }),
  );
});
