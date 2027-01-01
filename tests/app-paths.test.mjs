import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isEffectivelyEmptyClausesDb } from '../src/app-paths.mjs';

describe('app-paths clause DB seeding guards', () => {
  it('treats a zero-content skeleton clause DB as uninitialized', () => {
    assert.equal(isEffectivelyEmptyClausesDb({
      serviceTemplates: {},
      paymentPatterns: [],
      standardTerms: {},
      clauses: {},
    }), true);
  });

  it('preserves DBs that contain learned or user clause content', () => {
    assert.equal(isEffectivelyEmptyClausesDb({
      serviceTemplates: [],
      paymentPatterns: [],
      standardTerms: {},
      clauses: {
        paymentTerms: {
          category: 'תמורה ותנאי תשלום',
          clauses: [{ id: 'payment-advance', text: '35% advance' }],
        },
      },
    }), false);
  });

  it('preserves DBs that only contain templates or standard terms', () => {
    assert.equal(isEffectivelyEmptyClausesDb({
      serviceTemplates: [{ type: 'video', name: 'Video' }],
      paymentPatterns: [],
      standardTerms: {},
      clauses: {},
    }), false);

    assert.equal(isEffectivelyEmptyClausesDb({
      serviceTemplates: [],
      paymentPatterns: [],
      standardTerms: { quoteValidityDays: 30 },
      clauses: {},
    }), false);
  });
});
