import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import express from 'express';import helmet from 'helmet';import cookieParser from 'cookie-parser';import rateLimit from 'express-rate-limit';import mongoose from 'mongoose';import bcrypt from 'bcryptjs';import jwt from 'jsonwebtoken';import Stripe from 'stripe';import {z} from 'zod';
import {User,Progress,Lesson,Cohort,Seat,Submission,Payment,CohortApplication} from './models.js';
import {courseLessons} from './course.js';
import { curriculum } from '../../client/src/curriculum.js';
import { liveSessions } from '../../client/src/cohortSchedule.js';
import { labChecksForWeek } from '../../client/src/taskFlowLabs.js';
import { createCheckoutSession } from './payments.js';
import { autogradeUpdate, createProjectChecker, readProjectCooldown } from './project-autograde.js';
import { accountMailer, passwordResetLifetime, verificationLifetime } from './verification-email.js';
if(!process.env.JWT_SECRET || process.env.JWT_SECRET.length<32) throw Error('Set a strong JWT_SECRET in server/.env');
if(!process.env.MONGODB_URI) throw Error('Set MONGODB_URI in server/.env');
// Cloud Run's VPC connection can take longer to initialize than one selection window.
const mongoStartupAttempts = process.env.NODE_ENV === 'production' ? 3 : 1;
for (let attempt = 1; attempt <= mongoStartupAttempts; attempt += 1) {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    break;
  } catch (error) {
    if (error.name !== 'MongooseServerSelectionError' || attempt === mongoStartupAttempts) throw error;
    console.warn(`MongoDB startup selection timed out (attempt ${attempt} of ${mongoStartupAttempts}). Retrying.`);
    await delay(1000);
  }
}
const app=express();app.disable('x-powered-by');app.use(helmet());app.use(cookieParser());
await CohortApplication.init();
const gradingCooldown = mongoose.connection.collection('academyratelimits');
const checkProject = createProjectChecker({ cooldown: gradingCooldown });
const stripe=process.env.STRIPE_SECRET_KEY?new Stripe(process.env.STRIPE_SECRET_KEY):null;
const publicEnrollmentOpen = process.env.ACADEMY_PUBLIC_ENROLLMENT_ENABLED === 'true';
const checkoutAvailable = Boolean(publicEnrollmentOpen && stripe && process.env.STRIPE_WEBHOOK_SECRET &&
  process.env.STRIPE_PRICE_SELF && process.env.STRIPE_PRICE_MENTORED);
const origin=process.env.PUBLIC_URL||'http://localhost:5173';
const sendAccountEmail = accountMailer(origin);
// Stripe needs the unmodified raw request body to verify its signature.
app.post('/api/payments/webhook',express.raw({type:'application/json'}),async(req,res)=>{
  if(!process.env.STRIPE_WEBHOOK_SECRET)return res.sendStatus(503);
  let event;
  try{event=Stripe.webhooks.constructEvent(req.body,req.headers['stripe-signature'],process.env.STRIPE_WEBHOOK_SECRET)}catch{return res.sendStatus(400)}
  try{
    if(event.type==='checkout.session.completed'||event.type==='checkout.session.async_payment_succeeded'){
      const session=event.data.object;
      const plan=session.metadata?.plan;
      const userId=session.client_reference_id;
      if(!['self','mentored'].includes(plan)||!userId||!mongoose.isObjectIdOrHexString(userId))return res.sendStatus(400);
      const paymentMatch={$or:[{sessionId:session.id},...(session.metadata?.paymentRequestId?[{requestId:session.metadata.paymentRequestId}]:[])],user:userId,plan};
      if(session.payment_status!=='paid'){
        const linked=await Payment.findOneAndUpdate({...paymentMatch,status:{$in:['pending','failed']}},{$set:{sessionId:session.id}},{new:true});
        if(linked)return res.json({received:true});
        const existing=await Payment.findOne({$or:paymentMatch.$or});
        if(!existing)throw new Error('Checkout payment record is not available yet.');
        if(String(existing.user)!==userId||existing.plan!==plan)return res.sendStatus(400);
        return res.json({received:true});
      }
      const paymentIntentId=typeof session.payment_intent==='string'?session.payment_intent:session.payment_intent?.id;
      const payment=await Payment.findOneAndUpdate(
        {...paymentMatch,status:{$ne:'refunded'}},
        {$set:{sessionId:session.id,status:'paid',...(paymentIntentId?{paymentIntentId}:{})}},
        {new:true},
      );
      if(!payment){
        const existing=await Payment.findOne({sessionId:session.id});
        if(existing?.status==='refunded')return res.json({received:true});
        if(existing)return res.sendStatus(400);
        throw new Error('Checkout payment record is not available yet.');
      }
      const user=await User.findById(payment.user);
      if(!user)throw new Error('Checkout customer account is not available.');
      const rank={free:0,self:1,mentored:2};
      if(user.manualPlan===undefined)user.manualPlan=user.plan;
      if(rank[payment.plan]>rank[user.plan]){
        user.plan=payment.plan;
      }
      await user.save();
    }else if(event.type==='checkout.session.async_payment_failed'){
      const session=event.data.object;
      const plan=session.metadata?.plan;
      const userId=session.client_reference_id;
      if(!['self','mentored'].includes(plan)||!userId||!mongoose.isObjectIdOrHexString(userId))return res.sendStatus(400);
      const paymentMatch={$or:[{sessionId:session.id},...(session.metadata?.paymentRequestId?[{requestId:session.metadata.paymentRequestId}]:[])],user:userId,plan,status:'pending'};
      const failed=await Payment.updateOne(paymentMatch,{$set:{sessionId:session.id,status:'failed'}});
      if(failed.matchedCount===0){
        const existing=await Payment.findOne({$or:paymentMatch.$or});
        if(!existing)throw new Error('Checkout payment record is not available yet.');
        if(String(existing.user)!==userId||existing.plan!==plan)return res.sendStatus(400);
      }
    }else if(event.type==='charge.refunded'){
      const charge=event.data.object;
      if(!Number.isFinite(charge.amount)||charge.amount<=0||!Number.isFinite(charge.amount_refunded)||charge.amount_refunded<charge.amount)return res.json({received:true});
      const paymentIntentId=typeof charge.payment_intent==='string'?charge.payment_intent:charge.payment_intent?.id;
      if(!paymentIntentId)return res.json({received:true});
      let payment=await Payment.findOneAndUpdate(
        {paymentIntentId,status:'paid'},
        {$set:{status:'refunded'}},
        {new:false},
      );
      if(!payment){
        payment=await Payment.findOne({paymentIntentId});
        if(!payment)throw new Error('Refunded payment record is not available yet.');
        if(payment.status!=='refunded')return res.json({received:true});
      }
      const user=await User.findById(payment.user);
      if(!user)throw new Error('Refunded customer account is not available.');
      const rank={free:0,self:1,mentored:2};
      const manualPlan=user.manualPlan??user.plan;
      const activePayments=await Payment.find({user:user._id,status:'paid'}).select('plan').lean();
      const restoredPlan=activePayments.reduce((best,item)=>rank[item.plan]>rank[best]?item.plan:best,manualPlan);
      if(rank[restoredPlan]<rank[user.plan]){
        user.plan=restoredPlan;
        await user.save();
      }
    }
    res.json({received:true});
  }catch(e){console.error('Webhook processing failed',{error:e.name});res.sendStatus(500)}
});
app.use(express.json({limit:'32kb'}));app.use('/api/auth',rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:'draft-7',legacyHeaders:false,skip:req=>['GET','HEAD','OPTIONS'].includes(req.method)}));
const wrap=f=>(req,res,next)=>Promise.resolve(f(req,res,next)).catch(next);const safeUser=u=>({id:String(u._id),name:u.name,email:u.email,role:u.role,plan:u.plan,emailVerifiedAt:u.emailVerifiedAt??null,signInAlerts:Boolean(u.signInAlerts),previousSignInAt:u.previousSignInAt??null,recentSignIns:u.recentSignIns??[u.lastSignInAt,u.previousSignInAt].filter(Boolean),passwordChangedAt:u.passwordChangedAt??null,otherSessionsRevokedAt:u.otherSessionsRevokedAt??null});
const cookieOptions={httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:7*864e5};
const csrfOptions={sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:7*864e5};
const sessionCookie = '__session';
const csrfToken = session => createHmac('sha256', process.env.JWT_SECRET).update('academy-csrf:').update(session).digest('hex');
const setSessionCookies = (res, session) => {
  res.cookie(sessionCookie, session, cookieOptions);
  res.cookie('academy_csrf', csrfToken(session), csrfOptions);
};
const issue=(res,user)=>{
  const session = jwt.sign({id:String(user._id),version:user.sessionVersion??0},process.env.JWT_SECRET,{expiresIn:'7d'});
  setSessionCookies(res, session);
  res.json({user:safeUser(user)});
};
const csrf=(req,res,next)=>{
  const supplied=req.get('x-csrf-token')||'';
  const session=req.cookies[sessionCookie];
  if(!/^[a-f0-9]{64}$/.test(supplied)||typeof session!=='string'||!session||!timingSafeEqual(Buffer.from(supplied),Buffer.from(csrfToken(session))))return res.status(403).json({error:'Refresh the page and try again.'});
  next();
};
app.use('/api', (req,res,next) => {
  if (!['GET','HEAD','OPTIONS'].includes(req.method) || req.path === '/payments/webhook') return next();
  res.set('Cache-Control', 'private, no-store');
  const session = req.cookies[sessionCookie];
  if (typeof session === 'string' && session) {
    res.cookie('academy_csrf', csrfToken(session), csrfOptions);
  } else {
    setSessionCookies(res, randomBytes(32).toString('hex'));
  }
  next();
});
app.use('/api', (req,res,next) => {
  if (['GET','HEAD','OPTIONS'].includes(req.method) || req.path === '/payments/webhook') return next();
  csrf(req,res,next);
});
const canSignIn = user => user.role === 'instructor' || Boolean(user.emailVerifiedAt);
const verificationCooldown = 60 * 1000;
const verificationWait = user => Math.max(0, Math.ceil((Number(user.emailVerificationSentAt ?? 0) + verificationCooldown - Date.now()) / 1000));
const verificationRequired = (res, user) => res.status(403).json({
  error: 'Verify your email before signing in.', code: 'email-verification-required', resendAfterSeconds: verificationWait(user),
});
const auth=wrap(async(req,res,next)=>{try{const token=req.cookies[sessionCookie];if(!token)return res.sendStatus(401);const payload=jwt.verify(token,process.env.JWT_SECRET);const user=await User.findById(payload.id);if(!user||(payload.version??0)!==(user.sessionVersion??0))return res.sendStatus(401);if(!canSignIn(user))return verificationRequired(res,user);req.user=user;next()}catch{return res.sendStatus(401)}});
const instructor=(req,res,next)=>req.user.role==='instructor'?next():res.sendStatus(403);
const paid=(req,res,next)=>req.user.plan==='free'?res.status(403).json({error:'Enroll to access paid lessons'}):next();
const parse=(schema,body)=>{const v=schema.safeParse(body);if(!v.success){const e=new Error('Invalid input');e.status=400;throw e}return v.data};
const foundingCohort = 'cohort-1';
const applicationReviewStatus = z.enum(['pending', 'contacted', 'accepted', 'waitlisted', 'declined']);
const cohortCalendarDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit',
});
const dueFollowUpDates = () => ({ $gte: '0001-01-01', $lte: cohortCalendarDate.format(new Date()) });
const literalSearch = value => ({ $regex: value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' });
const applicationInput = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(200).transform(email => email.toLowerCase()),
  github: z.string().trim().regex(/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i)
    .transform(username => username.toLowerCase()),
  operatingSystem: z.enum(['Windows', 'macOS', 'Linux', 'Other']),
  timezone: z.string().trim().min(1).max(80).refine(timezone => {
    try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }); return true; }
    catch { return false; }
  }),
  goal: z.string().trim().min(10).max(1000),
});
const applicationRateLimit = rateLimit({
  windowMs: 15 * 60_000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Too many application attempts. Try again in a few minutes.' },
});
app.post('/api/cohort-applications', applicationRateLimit, wrap(async (req, res) => {
  if (!publicEnrollmentOpen) return res.status(403).json({ error: 'Public enrollment is currently closed.' });
  const values = applicationInput.safeParse(req.body);
  if (!values.success) {
    return res.status(400).json({ error: 'Check your email, GitHub username, time zone, and learning goal.' });
  }
  try {
    await CohortApplication.create({ ...values.data, cohort: foundingCohort });
  } catch (error) {
    // A retry should get the same response without replacing the first application.
    if (error.code !== 11000) throw error;
  }
  res.status(202).json({ received: true });
}));
app.get('/api/instructor/cohort-applications', auth, instructor, wrap(async (req, res) => {
  const page = parse(z.coerce.number().int().min(1).max(10000), req.query.page ?? 1);
  const status = parse(applicationReviewStatus.optional(), req.query.status);
  const search = parse(z.string().trim().max(200), req.query.q ?? '');
  const followUp = parse(z.enum(['missing', 'due', 'upcoming']).optional(), req.query.followUp);
  const hasScheduledDates = followUp === 'due' || followUp === 'upcoming';
  const order = parse(
    z.enum(['newest', 'oldest', 'due']).refine(value => value !== 'due' || hasScheduledDates),
    req.query.order ?? (hasScheduledDates ? 'due' : 'newest'),
  );
  const direction = order === 'oldest' ? 1 : -1;
  const sort = order === 'due'
    ? { followUpDueDate: 1, createdAt: 1, _id: 1 }
    : { createdAt: direction, _id: direction };
  const pageSize = 20;
  const matches = { cohort: foundingCohort };
  if (followUp === 'missing') matches.lastFollowUpAt = null;
  if (followUp === 'due') matches.followUpDueDate = dueFollowUpDates();
  if (followUp === 'upcoming') matches.followUpDueDate = { $gt: cohortCalendarDate.format(new Date()) };
  if (search) {
    const match = literalSearch(search);
    matches.$or = [{ name: match }, { email: match }, { github: match }];
  }
  const filter = { ...matches };
  if (status) filter.reviewStatus = status === 'pending' ? { $in: ['pending', null] } : status;
  const [applications, counts] = await Promise.all([
    CohortApplication.find(filter).sort(sort)
      .skip((page - 1) * pageSize).limit(pageSize).select('-__v -cohort -updatedAt').lean(),
    CohortApplication.aggregate([
      { $match: matches },
      { $group: { _id: { $ifNull: ['$reviewStatus', 'pending'] }, count: { $sum: 1 } } },
    ]),
  ]);
  const statusCounts = Object.fromEntries(counts.map(({ _id, count }) => [_id, count]));
  const total = status ? (statusCounts[status] ?? 0) : counts.reduce((sum, row) => sum + row.count, 0);
  res.set('Cache-Control', 'private, no-store').json({ applications, total, pageSize, statusCounts });
}));
app.patch('/api/instructor/cohort-applications/:id', auth, instructor, wrap(async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(400);
  const { recordFollowUp, ...changes } = parse(z.object({
    reviewStatus: applicationReviewStatus.optional(),
    reviewNotes: z.string().trim().max(2000).optional(),
    followUpDueDate: z.iso.date().nullable().optional(),
    recordFollowUp: z.literal(true).optional(),
  }).refine(value => Object.keys(value).length > 0)
    .refine(value => !value.recordFollowUp || value.followUpDueDate === undefined), req.body);
  let update = { $set: changes };
  if (recordFollowUp || changes.reviewStatus !== undefined) {
    // Record history using the current stored fields in the same atomic update.
    const fields = Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, { $literal: value }]));
    if (recordFollowUp) {
      fields.followUpDueDate = null;
      fields.lastFollowUpAt = '$$NOW';
      fields.previousFollowUps = {
        $concatArrays: [
          { $cond: [{ $ifNull: ['$lastFollowUpAt', false] }, ['$lastFollowUpAt'], []] },
          { $ifNull: ['$previousFollowUps', []] },
        ],
      };
    }
    if (changes.reviewStatus !== undefined) {
      const previousStatus = { $ifNull: ['$reviewStatus', 'pending'] };
      const history = { $ifNull: ['$reviewStatusHistory', []] };
      fields.reviewStatusHistory = {
        $cond: [
          { $eq: [previousStatus, changes.reviewStatus] },
          history,
          { $concatArrays: [[{ from: previousStatus, to: changes.reviewStatus, changedAt: '$$NOW' }], history] },
        ],
      };
    }
    update = [{ $set: fields }];
  }
  const application = await CohortApplication.findOneAndUpdate(
    { _id: req.params.id, cohort: foundingCohort },
    update,
    { new: true, runValidators: true },
  ).select('-__v -cohort -updatedAt').lean();
  if (!application) return res.sendStatus(404);
  res.set('Cache-Control', 'private, no-store').json(application);
}));
const authSchema=z.object({email:z.string().email().max(200),password:z.string().min(8).max(128)});
const newPasswordSchema = authSchema.shape.password.refine(value => Buffer.byteLength(value) <= 72);
const fingerprint = token => createHash('sha256').update(token).digest('hex');
function newVerification() {
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  return {
    token,
    fields: {
      emailVerificationHash: fingerprint(token),
      emailVerificationExpiresAt: new Date(now + verificationLifetime),
      emailVerificationSentAt: new Date(now),
    },
  };
}

async function deliverVerification(res, user, token) {
  try {
    await sendAccountEmail(user.email, 'verification', token);
  } catch {
    await User.updateOne({ _id: user._id, emailVerificationHash: fingerprint(token) }, { $unset: { emailVerificationSentAt: 1 } });
    return res.status(503).json({ error: 'Email delivery failed. Try sending another verification email.', code: 'verification-delivery-failed' });
  }
  return res.status(202).json({ verificationRequired: true, resendAfterSeconds: verificationWait(user) });
}

app.post('/api/auth/register', wrap(async (req, res) => {
  const values = parse(authSchema.extend({ name: z.string().trim().min(2).max(80) }), req.body);
  if (!sendAccountEmail) return res.status(503).json({ error: 'Account email delivery is not configured.' });
  const email = values.email.toLowerCase();
  const verification = newVerification();
  let user;
  try {
    user = await User.create({
      name: values.name, email, passwordHash: await bcrypt.hash(values.password, 12), ...verification.fields,
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    return res.status(409).json({ error: 'Account already exists. Sign in to continue.' });
  }
  return deliverVerification(res, user, verification.token);
}));

app.post('/api/auth/login', wrap(async (req, res) => {
  const values = parse(authSchema, req.body);
  const user = await User.findOne({ email: values.email.toLowerCase() });
  if (!user || !await bcrypt.compare(values.password, user.passwordHash)) return res.status(401).json({ error: 'Incorrect email or password' });
  if (!canSignIn(user)) return verificationRequired(res, user);
  const signedIn = await User.findOneAndUpdate({ _id: user.id, passwordHash: user.passwordHash }, [{
    $set: {
      previousSignInAt: { $ifNull: ['$lastSignInAt', null] },
      lastSignInAt: '$$NOW',
      recentSignIns: { $slice: [{ $concatArrays: [
        ['$$NOW'],
        { $ifNull: ['$recentSignIns', { $filter: {
          input: [{ $ifNull: ['$lastSignInAt', null] }, { $ifNull: ['$previousSignInAt', null] }],
          as: 'date',
          cond: { $ne: ['$$date', null] },
        } }] },
      ] }, 5] },
    },
  }], { new: true });
  if (!signedIn) return res.status(401).json({ error: 'Incorrect email or password' });
  if (signedIn.signInAlerts) await sendSecurityNotice(signedIn, 'signInAlert');
  issue(res, signedIn);
}));

async function resendVerification(res, user) {
  if (user.emailVerifiedAt) return res.json({ verificationRequired: false });
  if (!sendAccountEmail) return res.status(503).json({ error: 'Account email delivery is not configured.' });
  const verification = newVerification();
  const updated = await User.findOneAndUpdate({
    _id: user._id,
    emailVerifiedAt: null,
    $or: [{ emailVerificationSentAt: { $exists: false } }, { emailVerificationSentAt: { $lte: new Date(Date.now() - verificationCooldown) } }],
  }, { $set: verification.fields }, { new: true });
  if (!updated) {
    const latest = await User.findById(user.id).select('emailVerifiedAt emailVerificationSentAt').lean();
    if (latest?.emailVerifiedAt) return res.json({ verificationRequired: false });
    const resendAfterSeconds = Math.max(1, latest ? verificationWait(latest) : 0);
    return res.set('Retry-After', String(resendAfterSeconds)).status(429).json({
      error: 'Please wait before requesting another verification email.', resendAfterSeconds,
    });
  }
  return deliverVerification(res, updated, verification.token);
}

app.post('/api/auth/resend-verification', wrap(async (req, res) => {
  const values = parse(authSchema, req.body);
  const user = await User.findOne({ email: values.email.toLowerCase() });
  if (!user || !await bcrypt.compare(values.password, user.passwordHash)) return res.status(401).json({ error: 'Incorrect email or password' });
  return resendVerification(res, user);
}));

app.post('/api/auth/verify-email', wrap(async (req, res) => {
  const { token, password } = parse(z.object({
    token: z.string().regex(/^[a-f0-9]{64}$/), password: authSchema.shape.password,
  }), req.body);
  const filter = { emailVerificationHash: fingerprint(token), emailVerifiedAt: null };
  const user = await User.findOne({ ...filter, emailVerificationExpiresAt: { $gt: new Date() } });
  if (!user) return res.status(400).json({ error: 'This link has expired or was already used. Sign in to request a new one.' });
  if (!await bcrypt.compare(password, user.passwordHash)) return res.status(401).json({ error: 'Incorrect Academy password' });
  const verified = await User.updateOne({ ...filter, emailVerificationExpiresAt: { $gt: new Date() } }, {
    $set: { emailVerifiedAt: new Date() },
    $unset: { emailVerificationHash: 1, emailVerificationExpiresAt: 1, emailVerificationSentAt: 1 },
  });
  if (!verified.modifiedCount) return res.status(400).json({ error: 'This link has expired or was already used. Sign in to request a new one.' });
  res.set('Cache-Control', 'private, no-store').json({ verified: true, email: user.email });
}));
app.post('/api/auth/forgot-password', wrap(async (req, res) => {
  const { email } = parse(authSchema.pick({ email: true }), req.body);
  if (!sendAccountEmail) return res.status(503).json({ error: 'Account email delivery is not configured.' });
  const token = randomBytes(32).toString('hex');
  const hash = fingerprint(token);
  const now = Date.now();
  const user = await User.findOneAndUpdate({
    email: email.toLowerCase(),
    emailVerifiedAt: { $type: 'date' },
    $or: [{ passwordResetSentAt: { $exists: false } }, { passwordResetSentAt: { $lte: new Date(now - 60000) } }],
  }, { $set: {
    passwordResetHash: hash,
    passwordResetExpiresAt: new Date(now + passwordResetLifetime),
    passwordResetSentAt: new Date(now),
  } }, { new: true }).select('email').lean();
  if (user) {
    try {
      await sendAccountEmail(user.email, 'passwordReset', token);
    } catch {
      await User.updateOne({ _id: user._id, passwordResetHash: hash }, { $unset: { passwordResetSentAt: 1 } });
      console.error('Academy password reset email delivery failed');
    }
  }
  res.status(202).json({ accepted: true });
}));

async function sendSecurityNotice(user, kind) {
  if (!sendAccountEmail || !user.emailVerifiedAt) return;
  try {
    await sendAccountEmail(user.email, kind);
  } catch {
    console.error('Academy security email could not be delivered');
  }
}

app.post('/api/auth/reset-password', wrap(async (req, res) => {
  const { token, password } = parse(z.object({
    token: z.string().regex(/^[a-f0-9]{64}$/),
    password: newPasswordSchema,
  }), req.body);
  const filter = {
    passwordResetHash: fingerprint(token),
    passwordResetExpiresAt: { $gt: new Date() },
    emailVerifiedAt: { $type: 'date' },
  };
  if (!await User.exists(filter)) return res.status(400).json({ error: 'This reset link has expired or was already used.' });
  const passwordHash = await bcrypt.hash(password, 12);
  const saved = await User.findOneAndUpdate({ ...filter, passwordResetExpiresAt: { $gt: new Date() } }, {
    $set: { passwordHash },
    $inc: { sessionVersion: 1 },
    $currentDate: { passwordChangedAt: true },
    $unset: { passwordResetHash: 1, passwordResetExpiresAt: 1, passwordResetSentAt: 1 },
  }, { new: true }).select('email emailVerifiedAt').lean();
  if (!saved) return res.status(400).json({ error: 'This reset link has expired or was already used.' });
  await sendSecurityNotice(saved, 'passwordChanged');
  res.json({ reset: true });
}));
const accountSecurityLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });
app.post('/api/account/verify-email', accountSecurityLimit, auth, wrap(async (req, res) => {
  return resendVerification(res, req.user);
}));
app.patch('/api/account/sign-in-alerts', accountSecurityLimit, auth, wrap(async (req, res) => {
  const { enabled } = parse(z.object({ enabled: z.boolean() }), req.body);
  if (!req.user.emailVerifiedAt) return res.status(403).json({ error: 'Verify your email to receive sign-in alerts.' });
  if (enabled && !sendAccountEmail) return res.status(503).json({ error: 'Account email delivery is not configured.' });
  const user = await User.findByIdAndUpdate(req.user.id, { $set: { signInAlerts: enabled } }, { new: true });
  if (!user) return res.sendStatus(401);
  res.set('Cache-Control', 'private, no-store').json({ user: safeUser(user) });
}));
app.post('/api/account/password', accountSecurityLimit, auth, wrap(async (req, res) => {
  const { currentPassword, newPassword } = parse(z.object({
    currentPassword: authSchema.shape.password,
    newPassword: newPasswordSchema,
  }), req.body);
  if (!await bcrypt.compare(currentPassword, req.user.passwordHash)) {
    return res.status(400).json({ error: 'Incorrect current password.' });
  }
  if (await bcrypt.compare(newPassword, req.user.passwordHash)) {
    return res.status(400).json({ error: 'Choose a password different from your current one.' });
  }
  const saved = await User.findOneAndUpdate({ _id: req.user.id, passwordHash: req.user.passwordHash }, {
    $set: { passwordHash: await bcrypt.hash(newPassword, 12) },
    $inc: { sessionVersion: 1 },
    $currentDate: { passwordChangedAt: true },
    $unset: { passwordResetHash: 1, passwordResetExpiresAt: 1, passwordResetSentAt: 1 },
  }, { new: true });
  if (!saved) return res.status(409).json({ error: 'Your password changed in another session. Sign in again.' });
  await sendSecurityNotice(saved, 'passwordChanged');
  res.set('Cache-Control', 'private, no-store');
  issue(res, saved);
}));
app.post('/api/account/revoke-other-sessions', accountSecurityLimit, auth, wrap(async (req, res) => {
  const { currentPassword } = parse(z.object({ currentPassword: authSchema.shape.password }), req.body);
  if (!await bcrypt.compare(currentPassword, req.user.passwordHash)) {
    return res.status(400).json({ error: 'Incorrect current password.' });
  }
  const saved = await User.findOneAndUpdate({
    _id: req.user.id,
    passwordHash: req.user.passwordHash,
    $expr: { $eq: [{ $ifNull: ['$sessionVersion', 0] }, req.user.sessionVersion ?? 0] },
  }, { $inc: { sessionVersion: 1 }, $currentDate: { otherSessionsRevokedAt: true } }, { new: true });
  if (!saved) return res.status(409).json({ error: 'Your session changed. Sign in again.' });
  res.set('Cache-Control', 'private, no-store');
  issue(res, saved);
}));
app.post('/api/auth/logout',(req,res)=>{setSessionCookies(res,randomBytes(32).toString('hex'));res.json({ok:true})});
app.get('/api/auth/me',auth,(req,res)=>res.json({user:safeUser(req.user)}));
const certificateAddressFields = z.object({
  recipient: z.string().trim().min(1).max(100),
  line1: z.string().trim().min(1).max(150),
  line2: z.string().trim().max(150).default(''),
  city: z.string().trim().min(1).max(100),
  region: z.string().trim().max(100).default(''),
  postalCode: z.string().trim().max(30).default(''),
  country: z.string().trim().min(1).max(100),
}).strict();

const certificateGraduate = wrap(async (req, res, next) => {
  if (req.user.role !== 'student' || req.user.plan === 'free') return res.sendStatus(403);
  const recent = await Submission.find({ user: req.user.id }).select('week status')
    .sort({ createdAt: -1 }).limit(100).lean();
  const latest = new Map();
  for (const item of recent) if (!latest.has(item.week)) latest.set(item.week, item.status);
  if (!curriculum.every((_, index) => latest.get(index + 1) === 'reviewed')) {
    return res.status(403).json({ error: 'Mailing requests open after all eight projects are reviewed.' });
  }
  next();
});

function privateResponse(req, res, next) {
  res.set('Cache-Control', 'private, no-store');
  next();
}

async function studentMailingRequest(id) {
  const student = await User.findById(id).select('certificateMailingAddress certificateMailedAt').lean();
  return { address: student?.certificateMailingAddress ?? null, mailedAt: student?.certificateMailedAt ?? null };
}

app.get('/api/account/certificate-mailing', privateResponse, auth, certificateGraduate, wrap(async (req, res) => {
  res.json(await studentMailingRequest(req.user.id));
}));

app.put('/api/account/certificate-mailing', privateResponse, auth, certificateGraduate, wrap(async (req, res) => {
  const address = parse(certificateAddressFields, req.body);
  const changedFields = Object.entries(address).map(([key, value]) => ({
    ['certificateMailingAddress.' + key]: { $ne: value },
  }));
  await User.updateOne({ _id: req.user.id, $or: changedFields }, {
    $set: { certificateMailingAddress: address, certificateMailingVersion: randomBytes(16).toString('hex') },
    $unset: { certificateMailedAt: 1 },
  }, { runValidators: true });
  res.json(await studentMailingRequest(req.user.id));
}));

app.delete('/api/account/certificate-mailing', privateResponse, auth, wrap(async (req, res) => {
  await User.updateOne({ _id: req.user.id }, {
    $unset: { certificateMailingAddress: 1, certificateMailingVersion: 1, certificateMailedAt: 1 },
  });
  res.sendStatus(204);
}));

app.get('/api/instructor/certificate-mailing', privateResponse, auth, instructor, wrap(async (req, res) => {
  const status = req.query.status ?? 'pending';
  const search = req.query.search ?? '';
  if (status !== 'pending' && status !== 'mailed') return res.sendStatus(400);
  if (typeof search !== 'string' || search.length > 100) return res.sendStatus(400);
  const filter = {
    certificateMailingAddress: { $exists: true }, role: 'student',
  };
  if (search.trim()) {
    const match = literalSearch(search.trim());
    filter.$or = [{ name: match }, { email: match }, { 'certificateMailingAddress.recipient': match }];
  }
  const statusFilters = {
    pending: { certificateMailedAt: null },
    mailed: { certificateMailedAt: { $type: 'date' } },
  };
  const pageFilter = { ...statusFilters[status] };
  if (req.query.after !== undefined) {
    if (typeof req.query.after !== 'string' || !mongoose.isObjectIdOrHexString(req.query.after)) return res.sendStatus(400);
    pageFilter._id = { $lt: new mongoose.Types.ObjectId(req.query.after) };
  }
  const pageSize = 30;
  const [{ students, pending, mailed }] = await User.aggregate([
    { $match: filter },
    { $project: {
      name: 1, email: 1, certificateMailingAddress: 1,
      certificateMailingVersion: 1, certificateMailedAt: 1,
    } },
    { $facet: {
      students: [{ $match: pageFilter }, { $sort: { _id: -1 } }, { $limit: pageSize + 1 }],
      pending: [{ $match: statusFilters.pending }, { $count: 'total' }],
      mailed: [{ $match: statusFilters.mailed }, { $count: 'total' }],
    } },
  ]);
  const requests = students.slice(0, pageSize);
  res.json({
    requests,
    next: students.length > pageSize ? requests.at(-1)._id : null,
    counts: { pending: pending[0]?.total ?? 0, mailed: mailed[0]?.total ?? 0 },
  });
}));

const certificateMailingVersion = z.string().regex(/^[a-f0-9]{32}$/).nullable();

app.patch('/api/instructor/certificate-mailing/:id', privateResponse, auth, instructor, wrap(async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(400);
  const { version } = parse(z.object({ version: certificateMailingVersion }).strict(), req.body);
  const result = await User.updateOne({
    _id: req.params.id, role: 'student', certificateMailingAddress: { $exists: true },
    certificateMailingVersion: version, certificateMailedAt: null,
  }, { $set: { certificateMailedAt: new Date() } });
  if (!result.modifiedCount) return res.status(409).json({ error: 'This request changed. Refresh the mailing list before marking it mailed.' });
  res.sendStatus(204);
}));

app.patch('/api/instructor/certificate-mailing/:id/return-to-pending', privateResponse, auth, instructor, wrap(async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(400);
  const { version } = parse(z.object({ version: certificateMailingVersion }).strict(), req.body);
  const result = await User.updateOne({
    _id: req.params.id, role: 'student', certificateMailingAddress: { $exists: true },
    certificateMailingVersion: version, certificateMailedAt: { $type: 'date' },
  }, {
    $unset: { certificateMailedAt: 1 },
    $set: { certificateMailingVersion: randomBytes(16).toString('hex') },
  });
  if (!result.modifiedCount) return res.status(409).json({ error: 'This request changed. Refresh the mailing list before returning it to pending.' });
  res.sendStatus(204);
}));
app.get('/api/curriculum',(req,res)=>res.json(curriculum.map(([title,project],i)=>({week:i+1,title,project}))));
app.get('/api/lessons',auth,paid,wrap(async(req,res)=>{
  const authoredLessons = await Lesson.find(req.user.role==='instructor'?{}:{published:true}).sort({week:1}).lean();
  res.json([...courseLessons, ...authoredLessons].sort((a, b) => a.week - b.week));
}));
const capstoneStarter = fileURLToPath(new URL('../resources/week-8-mern-task-tracker.zip', import.meta.url));
app.get('/api/lessons/week-8/starter', auth, paid, (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.download(capstoneStarter, 'week-8-mern-task-tracker.zip');
});
app.get('/api/progress',auth,wrap(async(req,res)=>res.json(await Progress.find({user:req.user.id}).lean())));
const labChecklistPath = '/api/progress/week-:week([1-8])/checklist';
const labChecklistField = week => week === 8 ? 'capstoneChecks' : 'labChecks';
app.get(labChecklistPath, auth, paid, wrap(async (req, res) => {
  const week = Number(req.params.week);
  const field = labChecklistField(week);
  const progress = await Progress.findOne({ user: req.user.id, week }).select(field).lean();
  res.set('Cache-Control', 'private, no-store').json({ checks: progress?.[field] ?? [] });
}));
app.patch(labChecklistPath, auth, paid, wrap(async (req, res) => {
  const week = Number(req.params.week);
  const field = labChecklistField(week);
  const checks = labChecksForWeek(week);
  const check = z.enum(checks);
  const toggle = z.object({ action: z.literal('toggle'), check, checked: z.boolean() });
  const schema = week === 8 ? z.discriminatedUnion('action', [
    z.object({ action: z.literal('import'), checks: z.array(check).max(checks.length) }),
    toggle,
  ]) : toggle;
  const change = parse(schema, req.body);
  const filter = { user: req.user.id, week };
  const update = change.action === 'import'
    ? [{ $set: {
      completed: { $ifNull: ['$completed', false] },
      capstoneChecks: { $ifNull: ['$capstoneChecks', { $literal: [...new Set(change.checks)] }] },
    } }]
    : { [change.checked ? '$addToSet' : '$pull']: { [field]: change.check } };
  const save = () => Progress.findOneAndUpdate(filter, update, { new: true, upsert: true }).select(field).lean();
  let progress;
  try {
    progress = await save();
  } catch (error) {
    if (error.code !== 11000) throw error;
    progress = await save();
  }
  res.set('Cache-Control', 'private, no-store').json({ checks: progress[field] ?? [] });
}));
app.put('/api/progress/:week',auth,paid,wrap(async(req,res)=>{const week=Number(req.params.week);if(!Number.isInteger(week)||week<1||week>8)return res.sendStatus(400);const {completed}=parse(z.object({completed:z.boolean()}),req.body);const doc=await Progress.findOneAndUpdate({user:req.user.id,week},{$set:{completed}},{upsert:true,new:true,runValidators:true});res.json(doc)}));
app.get('/api/cohorts',wrap(async(req,res)=>{const cohorts=await Cohort.find().sort({startDate:1}).lean();const results=cohorts.map(c=>({...c,meetingUrl:undefined}));res.json(results)}));
app.post('/api/cohorts/:id/join',auth,wrap(async(req,res)=>{if(req.user.plan!=='mentored')return res.status(403).json({error:'Mentorship plan required'});const cohort=await Cohort.findById(req.params.id);if(!cohort)return res.sendStatus(404);if(await Seat.exists({cohort:cohort.id,user:req.user.id}))return res.json({ok:true});const reserved=await Cohort.findOneAndUpdate({_id:cohort.id,$expr:{$lt:['$filled','$capacity']}},{$inc:{filled:1}},{new:true});if(!reserved)return res.status(409).json({error:'Cohort is full'});try{await Seat.create({cohort:cohort.id,user:req.user.id});res.json({ok:true})}catch(e){await Cohort.updateOne({_id:cohort.id},{$inc:{filled:-1}});if(e.code===11000)return res.json({ok:true});throw e}}));
app.get('/api/my-classes',auth,wrap(async(req,res)=>{const seats=await Seat.find({user:req.user.id}).populate('cohort');res.json(seats.map(s=>({id:s.cohort.id,name:s.cohort.name,startDate:s.cohort.startDate,meetingUrl:s.cohort.meetingUrl,sessionDays:s.cohort.sessionDays,sessionMinutes:s.cohort.sessionMinutes,sessions:s.cohort.sessions,timezone:s.cohort.timezone})))}));
app.post('/api/submissions',auth,paid,wrap(async(req,res)=>{const d=parse(z.object({week:z.number().int().min(1).max(8),url:z.string().trim().max(500).url().refine(value=>{try{const parsed=new URL(value);return parsed.protocol==='https:'&&!parsed.username&&!parsed.password&&Boolean(parsed.hostname)}catch{return false}},'Use a valid HTTPS link without embedded login credentials.' ).transform(value=>new URL(value).href),notes:z.string().max(3000).default('')}),req.body);res.status(201).json(await Submission.create({...d,user:req.user.id}))}));
const submissionGradeFilters = {
  passed: { 'autograde.status': 'passed' },
  failed: { 'autograde.status': 'failed' },
  waiting: { 'autograde.status': { $in: ['pending', 'missing'] } },
  incomplete: { 'autograde.status': 'incomplete' },
  ungraded: { 'autograde.status': { $nin: ['passed', 'failed', 'pending', 'missing', 'incomplete'] } },
};
app.get('/api/submissions',auth,wrap(async(req,res)=>{
  if (req.user.role === 'instructor') {
    const page = Number(req.query.page ?? 1);
    if (!Number.isInteger(page) || page < 1 || page > 10000) {
      return res.status(400).json({ error: 'Page must be a positive integer.' });
    }
    const grade = req.query.grade ?? '';
    if (typeof grade !== 'string' || (grade && !Object.hasOwn(submissionGradeFilters, grade))) {
      return res.status(400).json({ error: 'Choose a valid GitHub grading filter.' });
    }
    const { week = '', status = '', flagged = '', q = '' } = req.query;
    if ((week !== '' && (typeof week !== 'string' || !/^[1-8]$/.test(week))) ||
        !['', 'submitted', 'reviewed'].includes(status) || !['', 'true'].includes(flagged) ||
        typeof q !== 'string' || q.length > 100) {
      return res.status(400).json({ error: 'Choose valid review queue filters.' });
    }
    const filter = grade ? { ...submissionGradeFilters[grade] } : {};
    if (week) filter.week = Number(week);
    if (status) filter.status = status;
    if (flagged) filter.flaggedForFollowUp = true;
    if (q.trim()) {
      const match = literalSearch(q.trim());
      filter.user = { $in: await User.distinct('_id', { $or: [{ name: match }, { email: match }] }) };
    }
    const pageSize = 100;
    const [submissions, total] = await Promise.all([
      Submission.find(filter)
        .sort({flaggedForFollowUp:-1,status:-1,createdAt:-1,_id:-1})
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .populate('user','name email')
        .lean(),
      Submission.countDocuments(filter),
    ]);
    res.set('Cache-Control', 'private, no-store');
    return res.json({ submissions, total, page, pageSize });
  }
  res.json(await Submission.find({user:req.user.id}).select('-flaggedForFollowUp').sort({createdAt:-1}).limit(100).lean());
}));
const projectCheckLimit = rateLimit({
  windowMs: 5 * 60_000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false,
  keyGenerator: req => req.user.id,
  message: { error: 'Too many project checks. Try again in a few minutes.' },
});
app.post('/api/submissions/:id/autograde', privateResponse, auth, projectCheckLimit, wrap(async (req, res) => {
  if (req.user.role !== 'instructor' && req.user.plan === 'free') return res.sendStatus(403);
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(404);
  const filter = { _id: req.params.id };
  if (req.user.role !== 'instructor') filter.user = req.user.id;
  const submission = await Submission.findOne(filter).select('url').lean();
  if (!submission) return res.sendStatus(404);
  const checkedAt = new Date();
  const result = await checkProject(submission.url);
  if (result.status === 'rateLimited') {
    return res.set('Retry-After', String(result.retryAfter)).status(429).json({
      error: 'GitHub has temporarily limited project checks.',
      code: 'github_rate_limited',
      retryAfter: result.retryAfter,
    });
  }
  if (result.status === 'unavailable') {
    return res.status(503).json({ error: 'GitHub is unavailable for grading right now. Try again shortly.' });
  }
  const snapshot = { ...result, checkedAt };
  const updated = await Submission.findOneAndUpdate({
    ...filter,
    $or: [{ 'autograde.checkedAt': { $exists: false } }, { 'autograde.checkedAt': { $lte: checkedAt } }],
  }, autogradeUpdate(snapshot), { new: true, timestamps: false }).select('autograde').lean();
  const current = updated ?? await Submission.findOne(filter).select('autograde').lean();
  res.json(current?.autograde ?? snapshot);
}));
app.get('/api/instructor/stats', auth, instructor, wrap(async (req, res) => {
  const [students, mentored, submissions, cohorts, dueFollowUps, githubRetryAt] = await Promise.all([
    User.countDocuments({ role: 'student' }),
    User.countDocuments({ plan: 'mentored' }),
    Submission.countDocuments({ status: 'submitted' }),
    Cohort.countDocuments(),
    CohortApplication.countDocuments({ cohort: foundingCohort, followUpDueDate: dueFollowUpDates() }),
    readProjectCooldown(gradingCooldown),
  ]);
  res.set('Cache-Control', 'private, no-store').json({
    students, mentored, submissions, cohorts, dueFollowUps,
    githubRetryAt: githubRetryAt > Date.now() ? githubRetryAt : null,
  });
}));
app.get('/api/instructor/student-progress', auth, instructor, wrap(async (req, res) => {
  const { page, q, plan, capstoneStatus, nextWeek } = parse(z.object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    q: z.string().trim().max(200).default(''),
    plan: z.enum(['self', 'mentored']).optional(),
    capstoneStatus: z.enum(['none', 'submitted', 'reviewed']).optional(),
    nextWeek: z.coerce.number().int().min(1).max(curriculum.length).optional(),
  }), req.query);
  const pageSize = 25;
  const weeks = curriculum.map((_, index) => index + 1);
  const enrolled = { role: 'student', plan: plan ?? { $in: ['self', 'mentored'] } };
  if (q) {
    const match = literalSearch(q);
    enrolled.$or = [{ name: match }, { email: match }];
  }
  const latestCapstone = [
    { $lookup: {
      from: Submission.collection.name,
      localField: '_id',
      foreignField: 'user',
      pipeline: [
        { $match: { week: 8 } },
        { $sort: { createdAt: -1, _id: -1 } },
        { $limit: 1 },
        { $project: { status: 1 } },
      ],
      as: 'capstone',
    } },
    { $set: {
      capstoneStatus: { $ifNull: [{ $first: '$capstone.status' }, 'none'] },
      capstoneSubmissionId: { $ifNull: [{ $first: '$capstone._id' }, null] },
    } },
    { $unset: 'capstone' },
  ];
  const [{ students, count }] = await User.aggregate([
    { $match: enrolled },
    { $sort: { createdAt: -1, _id: -1 } },
    { $project: { name: 1, email: 1, plan: 1 } },
    ...(capstoneStatus ? [...latestCapstone, { $match: { capstoneStatus } }] : []),
    ...(nextWeek ? [
      { $lookup: {
        from: Progress.collection.name,
        localField: '_id',
        foreignField: 'user',
        pipeline: [
          { $match: { completed: true, week: { $gte: 1, $lte: nextWeek } } },
          { $project: { _id: 0, week: 1 } },
        ],
        as: 'completedThroughWeek',
      } },
      { $match: { $expr: { $setEquals: ['$completedThroughWeek.week', weeks.slice(0, nextWeek - 1)] } } },
      { $unset: 'completedThroughWeek' },
    ] : []),
    { $facet: {
      students: [
        { $skip: (page - 1) * pageSize },
        { $limit: pageSize },
        ...(capstoneStatus ? [] : latestCapstone),
      ],
      count: [{ $count: 'total' }],
    } },
  ]);
  const studentIds = students.map(student => student._id);
  const progress = new Map(studentIds.map(id => [String(id), {
    completed: new Set(),
    labCheckCounts: weeks.map(() => 0),
    weeklyProjects: weeks.map(() => null),
  }]));
  const [rows, latestProjects] = await Promise.all([
    Progress.find({ user: { $in: studentIds }, week: { $in: weeks } })
      .select('user week completed labChecks capstoneChecks').lean(),
    Submission.aggregate([
      { $match: { user: { $in: studentIds }, week: { $in: weeks.slice(0, -1) } } },
      { $sort: { user: 1, week: 1, createdAt: -1, _id: -1 } },
      { $group: {
        _id: { user: '$user', week: '$week' },
        submissionId: { $first: '$_id' },
        status: { $first: '$status' },
      } },
    ]),
  ]);
  for (const row of rows) {
    const studentProgress = progress.get(String(row.user));
    if (row.completed) studentProgress.completed.add(row.week);
    const savedChecks = row[labChecklistField(row.week)] ?? [];
    studentProgress.labCheckCounts[row.week - 1] = labChecksForWeek(row.week)
      .filter(check => savedChecks.includes(check)).length;
  }
  for (const { _id: { user, week }, submissionId, status } of latestProjects) {
    progress.get(String(user)).weeklyProjects[week - 1] = { submissionId, status };
  }
  res.set('Cache-Control', 'private, no-store').json({
    total: count[0]?.total ?? 0,
    page,
    pageSize,
    students: students.map(student => {
      const { completed, labCheckCounts, weeklyProjects } = progress.get(String(student._id));
      if (student.capstoneSubmissionId) {
        weeklyProjects[7] = { submissionId: student.capstoneSubmissionId, status: student.capstoneStatus };
      }
      return {
        ...student,
        completedWeeks: completed.size,
        nextIncompleteWeek: weeks.find(week => !completed.has(week)) ?? null,
        labCheckCounts,
        weeklyProjects,
        completedCapstoneChecks: labCheckCounts[7],
      };
    }),
  });
}));
function previousSubmission(instructorView) {
  return wrap(async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(400);
    const filter = { _id: req.params.id };
    if (!instructorView) filter.user = req.user.id;
    const current = await Submission.findOne(filter).select('user week createdAt').lean();
    if (!current) return res.sendStatus(404);

    const [previous, older] = await Submission.find({
      user: current.user,
      week: current.week,
      $or: [
        { createdAt: { $lt: current.createdAt } },
        { createdAt: current.createdAt, _id: { $lt: current._id } },
      ],
    }).sort({ createdAt: -1, _id: -1 }).limit(2).select('url notes feedback status createdAt').lean();
    res.set('Cache-Control', 'private, no-store').json({ previous: previous ?? null, hasOlder: Boolean(older) });
  });
}
app.get('/api/submissions/:id/previous', auth, paid, previousSubmission(false));
app.get('/api/instructor/submissions/:id/previous', auth, instructor, previousSubmission(true));
app.get('/api/instructor/submissions/:id', auth, instructor, wrap(async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(400);
  const submission = await Submission.findById(req.params.id).populate('user', 'name email').lean();
  if (!submission) return res.status(404).json({ error: 'Submission not found.' });
  res.set('Cache-Control', 'private, no-store').json(submission);
}));
const lessonInput = z.object({
  week: z.number().int().min(1).max(8),
  title: z.string().trim().min(3).max(150),
  content: z.string().max(30000),
  published: z.boolean(),
});
app.get('/api/instructor/lessons', auth, instructor, wrap(async (req, res) => {
  const lessons = await Lesson.find().sort({ week: 1, createdAt: -1, _id: -1 }).lean();
  res.set('Cache-Control', 'private, no-store').json(lessons);
}));
app.post('/api/instructor/lessons', auth, instructor, wrap(async (req, res) => {
  res.status(201).json(await Lesson.create(parse(lessonInput, req.body)));
}));
app.put('/api/instructor/lessons/:id', auth, instructor, wrap(async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(400);
  const lesson = await Lesson.findByIdAndUpdate(
    req.params.id, { $set: parse(lessonInput, req.body) }, { new: true, runValidators: true },
  );
  if (!lesson) return res.sendStatus(404);
  res.json(lesson);
}));
app.get('/api/instructor/cohorts', auth, instructor, wrap(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await Cohort.find().sort({ startDate: 1, _id: 1 }).select('name startDate capacity filled meetingUrl').lean());
}));
app.post('/api/instructor/cohorts',auth,instructor,wrap(async(req,res)=>{const d=parse(z.object({name:z.string().min(3).max(100),startDate:z.coerce.date(),meetingUrl:z.union([z.literal(''),z.string().trim().max(2048).url().refine(value=>{
  try {
    const url=new URL(value);
    return url.protocol==='https:'&&!url.username&&!url.password;
  } catch {
    return false;
  }
},'Use an HTTPS meeting link without login credentials.')]).default(''),timezone:z.string().max(80).default('America/Chicago')}),req.body);res.status(201).json(await Cohort.create({...d,capacity:10,sessionDays:liveSessions.map(session => session.day),sessions:liveSessions}))}));
app.patch('/api/instructor/submissions/:id', auth, instructor, wrap(async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(400);
  const { expectedFeedbackVersion, ...changes } = parse(z.object({
    feedback: z.string().trim().min(1).max(3000).optional(),
    flaggedForFollowUp: z.boolean().optional(),
    expectedFeedbackVersion: z.number().int().nonnegative().optional(),
  }).refine(value => value.feedback !== undefined || (value.flaggedForFollowUp !== undefined && value.expectedFeedbackVersion === undefined)), req.body);
  const filter = { _id: req.params.id };
  if (expectedFeedbackVersion === 0) filter.$or = [{ feedbackVersion: 0 }, { feedbackVersion: { $exists: false } }];
  else if (expectedFeedbackVersion !== undefined) filter.feedbackVersion = expectedFeedbackVersion;
  const update = changes.feedback === undefined
    ? { $set: changes }
    : { $set: { ...changes, status: 'reviewed' }, $inc: { feedbackVersion: 1 } };
  const saved = await Submission.findOneAndUpdate(filter, update, { new: true });
  if (saved) return res.json(saved);
  const current = await Submission.findById(req.params.id).select('feedback feedbackVersion status').lean();
  if (!current) return res.sendStatus(404);
  res.set('Cache-Control', 'private, no-store').status(409).json({
    error: 'Newer feedback was published.',
    current,
  });
}));
app.get('/api/enrollment-status', (_req, res) => res.json({ open: publicEnrollmentOpen, checkoutAvailable }));
app.post('/api/payments/checkout',auth,wrap(async(req,res)=>{
  if (!publicEnrollmentOpen) return res.status(403).json({ error: 'Public enrollment is currently closed.' });
  if (!checkoutAvailable) return res.status(503).json({ error: 'Payments are not configured yet' });
  const {plan}=parse(z.object({plan:z.enum(['self','mentored'])}),req.body);
  const price=plan==='self'?process.env.STRIPE_PRICE_SELF:process.env.STRIPE_PRICE_MENTORED;
  const session=await createCheckoutSession({stripe,Payment,user:req.user,plan,price,origin});
  res.json({url:session.url});
}));
app.get('/api/health',(req,res)=>res.json({ok:true}));
app.use((err,req,res,next)=>{
  const status = err.status || 500;
  if (status >= 500) console.error('Academy request failed', {
    method: req.method, route: req.route?.path, error: err.name,
  });
  res.status(status).json({ error: status < 500 ? err.message : 'Server error' });
});
app.listen(Number(process.env.PORT)||4000,()=>console.log('Academy API listening'));
