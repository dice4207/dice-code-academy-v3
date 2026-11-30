import { randomUUID } from 'node:crypto';

export async function createCheckoutSession({ stripe, Payment, user, plan, price, origin }) {
  const requestId = randomUUID();
  await Payment.create({
    sessionId: 'pending:' + requestId,
    requestId,
    user: user.id,
    plan,
    status: 'pending',
  });

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [{ price, quantity: 1 }],
    customer_email: user.email,
    client_reference_id: String(user.id),
    success_url: `${origin}/?checkout=success`,
    cancel_url: `${origin}/?checkout=cancel`,
    metadata: { userId: String(user.id), plan, paymentRequestId: requestId },
  }, { idempotencyKey: requestId });

  await Payment.updateOne({ requestId }, { $set: { sessionId: session.id } });
  return session;
}
