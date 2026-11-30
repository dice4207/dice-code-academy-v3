import assert from 'node:assert/strict';
import { createCheckoutSession } from '../src/payments.js';

const user = { id: '507f1f77bcf86cd799439011', email: 'student@example.test' };
const order = [];
let paymentRecord;
let update;
let checkoutRequest;
let idempotencyOptions;

const Payment = {
  async create(record) {
    order.push('payment-created');
    paymentRecord = record;
    return record;
  },
  async updateOne(filter, change) {
    order.push('payment-linked');
    update = { filter, change };
    return { matchedCount: 1 };
  },
};

const session = await createCheckoutSession({
  stripe: {
    checkout: {
      sessions: {
        async create(params, options) {
          assert.equal(order[0], 'payment-created', 'Persist the payment request before calling Stripe.');
          order.push('stripe-session-created');
          checkoutRequest = params;
          idempotencyOptions = options;
          return { id: 'cs_test_checkout', url: 'https://checkout.stripe.test/session' };
        },
      },
    },
  },
  Payment,
  user,
  plan: 'self',
  price: 'price_test_self',
  origin: 'https://academy.example.test',
});

assert.match(paymentRecord.requestId, /^[0-9a-f-]{36}$/i);
assert.equal(paymentRecord.sessionId, 'pending:' + paymentRecord.requestId);
assert.equal(paymentRecord.user, user.id);
assert.equal(paymentRecord.status, 'pending');
assert.equal(checkoutRequest.client_reference_id, user.id);
assert.deepEqual(checkoutRequest.metadata, {
  userId: user.id,
  plan: 'self',
  paymentRequestId: paymentRecord.requestId,
});
assert.equal(idempotencyOptions.idempotencyKey, paymentRecord.requestId);
assert.deepEqual(update, {
  filter: { requestId: paymentRecord.requestId },
  change: { $set: { sessionId: 'cs_test_checkout' } },
});
assert.equal(session.url, 'https://checkout.stripe.test/session');
assert.deepEqual(order, ['payment-created', 'stripe-session-created', 'payment-linked']);

const failureOrder = [];
await assert.rejects(createCheckoutSession({
  stripe: {
    checkout: {
      sessions: {
        async create() {
          failureOrder.push('stripe-failed');
          throw new Error('Temporary Stripe outage');
        },
      },
    },
  },
  Payment: {
    async create(record) {
      failureOrder.push('payment-created');
      assert.equal(record.status, 'pending');
      return record;
    },
    async updateOne() {
      failureOrder.push('unexpected-link');
    },
  },
  user,
  plan: 'mentored',
  price: 'price_test_mentored',
  origin: 'https://academy.example.test',
}), /Temporary Stripe outage/);
assert.deepEqual(failureOrder, ['payment-created', 'stripe-failed']);

console.log('Checkout persistence ordering, metadata, idempotency, and retry recovery passed.');
