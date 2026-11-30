import 'dotenv/config';
import mongoose from 'mongoose';
import { z } from 'zod';
import { User } from './models.js';

async function enroll() {
  const email = z.string().trim().toLowerCase().email().max(200).safeParse(process.argv[2]);
  if (!email.success || process.argv.length !== 3) {
    throw new Error('Usage: npm run enroll:pilot -- student@example.com');
  }
  if (!process.env.MONGODB_URI) {
    throw new Error('Set MONGODB_URI for the academy database.');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const result = await User.updateOne(
    { email: email.data, role: 'student', plan: 'free' },
    { $set: { plan: 'self', manualPlan: 'self' } },
  );
  if (result.modifiedCount === 1) {
    console.log('Self-paced pilot access granted to ' + email.data);
    return;
  }

  const user = await User.findOne({ email: email.data }).select('role plan').lean();
  if (!user) throw new Error('Student account not found. Ask the student to register first.');
  if (user.role !== 'student') throw new Error('Pilot enrollment is for student accounts.');
  console.log('This student already has course access (' + user.plan + ').');
}

try {
  await enroll();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
