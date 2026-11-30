import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import express from 'express';import helmet from 'helmet';import cookieParser from 'cookie-parser';import rateLimit from 'express-rate-limit';import mongoose from 'mongoose';import bcrypt from 'bcryptjs';import jwt from 'jsonwebtoken';import Stripe from 'stripe';import {z} from 'zod';
import {User,Progress,Lesson,Cohort,Seat,Submission,Payment,CohortApplication} from './models.js';
import {courseLessons} from './course.js';
import { curriculum } from '../../client/src/curriculum.js';
import { liveSessions } from '../../client/src/cohortSchedule.js';
if(!process.env.JWT_SECRET || process.env.JWT_SECRET.length<32) throw Error('Set a strong JWT_SECRET in server/.env');
if(!process.env.MONGODB_URI) throw Error('Set MONGODB_URI in server/.env');
await mongoose.connect(process.env.MONGODB_URI);const app=express();app.disable('x-powered-by');app.use(helmet());app.use(cookieParser());
await CohortApplication.init();
const stripe=process.env.STRIPE_SECRET_KEY?new Stripe(process.env.STRIPE_SECRET_KEY):null;
const origin=process.env.PUBLIC_URL||'http://localhost:5173';
// Stripe needs the unmodified raw request body to verify its signature.
app.post('/api/payments/webhook',express.raw({type:'application/json'}),async(req,res)=>{
  if(!stripe||!process.env.STRIPE_WEBHOOK_SECRET)return res.sendStatus(503);
  let event;
  try{event=stripe.webhooks.constructEvent(req.body,req.headers['stripe-signature'],process.env.STRIPE_WEBHOOK_SECRET)}catch{return res.sendStatus(400)}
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
  }catch(e){console.error('Webhook processing failed',e);res.sendStatus(500)}
});
app.use(express.json({limit:'32kb'}));app.use('/api/auth',rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:'draft-7',legacyHeaders:false}));
const wrap=f=>(req,res,next)=>Promise.resolve(f(req,res,next)).catch(next);const safeUser=u=>({id:String(u._id),name:u.name,email:u.email,role:u.role,plan:u.plan});
const cookieOptions={httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:7*864e5};
const csrfOptions={sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:7*864e5};
const issue=(res,user)=>{res.cookie('academy_session',jwt.sign({id:String(user._id)},process.env.JWT_SECRET,{expiresIn:'7d'}),cookieOptions);res.cookie('academy_csrf',randomBytes(32).toString('hex'),csrfOptions);res.json({user:safeUser(user)})};
const csrf=(req,res,next)=>{
  const supplied=req.get('x-csrf-token')||'';
  const cookie=req.cookies.academy_csrf||'';
  if(!/^[a-f0-9]{64}$/.test(supplied)||!cookie||supplied.length!==cookie.length||!timingSafeEqual(Buffer.from(supplied),Buffer.from(cookie)))return res.status(403).json({error:'Refresh the page and try again.'});
  next();
};
app.use('/api', (req,res,next) => {
  if (!['GET','HEAD','OPTIONS'].includes(req.method) || req.path === '/payments/webhook') return next();
  if (!req.cookies.academy_csrf) res.cookie('academy_csrf',randomBytes(32).toString('hex'),csrfOptions);
  next();
});
app.use('/api', (req,res,next) => {
  if (['GET','HEAD','OPTIONS'].includes(req.method) || req.path === '/payments/webhook') return next();
  csrf(req,res,next);
});
const auth=wrap(async(req,res,next)=>{try{const token=req.cookies.academy_session;if(!token)return res.sendStatus(401);const payload=jwt.verify(token,process.env.JWT_SECRET);const user=await User.findById(payload.id);if(!user)return res.sendStatus(401);req.user=user;next()}catch{return res.sendStatus(401)}});
const instructor=(req,res,next)=>req.user.role==='instructor'?next():res.sendStatus(403);
const paid=(req,res,next)=>req.user.plan==='free'?res.status(403).json({error:'Enroll to access paid lessons'}):next();
const parse=(schema,body)=>{const v=schema.safeParse(body);if(!v.success){const e=new Error('Invalid input');e.status=400;throw e}return v.data};
const foundingCohort = 'cohort-1';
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
  const pageSize = 20;
  const filter = { cohort: foundingCohort };
  const [applications, total] = await Promise.all([
    CohortApplication.find(filter).sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize).limit(pageSize).select('-__v -cohort -updatedAt').lean(),
    CohortApplication.countDocuments(filter),
  ]);
  res.set('Cache-Control', 'private, no-store').json({ applications, total, pageSize });
}));
const authSchema=z.object({email:z.string().email().max(200),password:z.string().min(8).max(128)});
app.post('/api/auth/register',csrf,wrap(async(req,res)=>{const d=parse(authSchema.extend({name:z.string().trim().min(2).max(80)}),req.body);const email=d.email.toLowerCase();if(await User.exists({email}))return res.status(409).json({error:'Account already exists'});const user=await User.create({name:d.name,email,passwordHash:await bcrypt.hash(d.password,12)});issue(res,user)}));
app.post('/api/auth/login',csrf,wrap(async(req,res)=>{const d=parse(authSchema,req.body);const user=await User.findOne({email:d.email.toLowerCase()});if(!user||!await bcrypt.compare(d.password,user.passwordHash))return res.status(401).json({error:'Incorrect email or password'});issue(res,user)}));
app.post('/api/auth/logout',csrf,(req,res)=>{res.clearCookie('academy_session',{path:'/',sameSite:'lax',secure:process.env.NODE_ENV==='production'});res.clearCookie('academy_csrf',{path:'/',sameSite:'lax',secure:process.env.NODE_ENV==='production'});res.json({ok:true})});
app.get('/api/auth/me',auth,(req,res)=>res.json({user:safeUser(req.user)}));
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
app.put('/api/progress/:week',auth,paid,wrap(async(req,res)=>{const week=Number(req.params.week);if(!Number.isInteger(week)||week<1||week>8)return res.sendStatus(400);const {completed}=parse(z.object({completed:z.boolean()}),req.body);const doc=await Progress.findOneAndUpdate({user:req.user.id,week},{$set:{completed}},{upsert:true,new:true,runValidators:true});res.json(doc)}));
app.get('/api/cohorts',wrap(async(req,res)=>{const cohorts=await Cohort.find().sort({startDate:1}).lean();const results=cohorts.map(c=>({...c,meetingUrl:undefined}));res.json(results)}));
app.post('/api/cohorts/:id/join',auth,wrap(async(req,res)=>{if(req.user.plan!=='mentored')return res.status(403).json({error:'Mentorship plan required'});const cohort=await Cohort.findById(req.params.id);if(!cohort)return res.sendStatus(404);if(await Seat.exists({cohort:cohort.id,user:req.user.id}))return res.json({ok:true});const reserved=await Cohort.findOneAndUpdate({_id:cohort.id,$expr:{$lt:['$filled','$capacity']}},{$inc:{filled:1}},{new:true});if(!reserved)return res.status(409).json({error:'Cohort is full'});try{await Seat.create({cohort:cohort.id,user:req.user.id});res.json({ok:true})}catch(e){await Cohort.updateOne({_id:cohort.id},{$inc:{filled:-1}});if(e.code===11000)return res.json({ok:true});throw e}}));
app.get('/api/my-classes',auth,wrap(async(req,res)=>{const seats=await Seat.find({user:req.user.id}).populate('cohort');res.json(seats.map(s=>({id:s.cohort.id,name:s.cohort.name,startDate:s.cohort.startDate,meetingUrl:s.cohort.meetingUrl,sessionDays:s.cohort.sessionDays,sessionMinutes:s.cohort.sessionMinutes,sessions:s.cohort.sessions,timezone:s.cohort.timezone})))}));
app.post('/api/submissions',auth,paid,wrap(async(req,res)=>{const d=parse(z.object({week:z.number().int().min(1).max(8),url:z.string().url().max(500).refine(x=>x.startsWith('https://'),'Use HTTPS'),notes:z.string().max(3000).default('')}),req.body);res.status(201).json(await Submission.create({...d,user:req.user.id}))}));
app.get('/api/submissions',auth,wrap(async(req,res)=>{
  if (req.user.role === 'instructor') {
    const page = Number(req.query.page ?? 1);
    if (!Number.isInteger(page) || page < 1 || page > 10000) {
      return res.status(400).json({ error: 'Page must be a positive integer.' });
    }
    const pageSize = 100;
    const [submissions, total] = await Promise.all([
      Submission.find()
        .sort({status:-1,createdAt:-1,_id:-1})
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .populate('user','name email')
        .lean(),
      Submission.countDocuments(),
    ]);
    res.set('Cache-Control', 'private, no-store');
    return res.json({ submissions, total, page, pageSize });
  }
  res.json(await Submission.find({user:req.user.id}).sort({createdAt:-1}).limit(100).lean());
}));
app.get('/api/instructor/stats',auth,instructor,wrap(async(req,res)=>res.json({students:await User.countDocuments({role:'student'}),mentored:await User.countDocuments({plan:'mentored'}),submissions:await Submission.countDocuments({status:'submitted'}),cohorts:await Cohort.countDocuments()})));
app.get('/api/instructor/student-progress', auth, instructor, wrap(async (req, res) => {
  const limit = 25;
  const enrolled = { role: 'student', plan: { $in: ['self', 'mentored'] } };
  const [students, total] = await Promise.all([
    User.find(enrolled).sort({ createdAt: -1, _id: -1 }).limit(limit).select('name email plan').lean(),
    User.countDocuments(enrolled),
  ]);
  const counts = await Progress.aggregate([
    { $match: { user: { $in: students.map(student => student._id) }, completed: true, week: { $in: [1, 2, 3, 4, 5, 6, 7, 8] } } },
    { $group: { _id: '$user', weeks: { $addToSet: '$week' } } },
  ]);
  const completed = new Map(counts.map(({ _id, weeks }) => [String(_id), weeks.length]));
  res.set('Cache-Control', 'private, no-store').json({
    total,
    students: students.map(student => ({
      ...student,
      completedWeeks: completed.get(String(student._id)) ?? 0,
    })),
  });
}));
function previousSubmission(instructorView) {
  return wrap(async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(400);
    const filter = { _id: req.params.id };
    if (!instructorView) filter.user = req.user.id;
    const current = await Submission.findOne(filter).select('user week createdAt').lean();
    if (!current) return res.sendStatus(404);

    const previous = await Submission.findOne({
      user: current.user,
      week: current.week,
      $or: [
        { createdAt: { $lt: current.createdAt } },
        { createdAt: current.createdAt, _id: { $lt: current._id } },
      ],
    }).sort({ createdAt: -1, _id: -1 }).select('url notes feedback status createdAt').lean();
    res.set('Cache-Control', 'private, no-store').json({ previous });
  });
}
app.get('/api/submissions/:id/previous', auth, paid, previousSubmission(false));
app.get('/api/instructor/submissions/:id/previous', auth, instructor, previousSubmission(true));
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
app.post('/api/instructor/cohorts',auth,instructor,wrap(async(req,res)=>{const d=parse(z.object({name:z.string().min(3).max(100),startDate:z.coerce.date(),meetingUrl:z.union([z.literal(''),z.string().url()]).default(''),timezone:z.string().max(80).default('America/Chicago')}),req.body);res.status(201).json(await Cohort.create({...d,capacity:10,sessionDays:liveSessions.map(session => session.day),sessions:liveSessions}))}));
app.patch('/api/instructor/submissions/:id',auth,instructor,wrap(async(req,res)=>{const d=parse(z.object({feedback:z.string().trim().min(1).max(3000)}),req.body);const doc=await Submission.findByIdAndUpdate(req.params.id,{$set:{...d,status:'reviewed'}},{new:true});if(!doc)return res.sendStatus(404);res.json(doc)}));
app.post('/api/payments/checkout',auth,wrap(async(req,res)=>{
  const {plan}=parse(z.object({plan:z.enum(['self','mentored'])}),req.body);
  const price=plan==='self'?process.env.STRIPE_PRICE_SELF:process.env.STRIPE_PRICE_MENTORED;
  if(!stripe||!price)return res.status(503).json({error:'Payments are not configured yet'});
  const requestId=randomUUID();
  await Payment.create({sessionId:'pending:'+requestId,requestId,user:req.user.id,plan});
  const session=await stripe.checkout.sessions.create({
    mode:'payment',line_items:[{price,quantity:1}],customer_email:req.user.email,
    client_reference_id:String(req.user.id),success_url:`${origin}/?checkout=success`,
    cancel_url:`${origin}/?checkout=cancel`,metadata:{userId:String(req.user.id),plan,paymentRequestId:requestId},
  },{idempotencyKey:requestId});
  await Payment.updateOne({requestId},{$set:{sessionId:session.id}});
  res.json({url:session.url});
}));
app.get('/api/health',(req,res)=>res.json({ok:true}));
app.use((err,req,res,next)=>{console.error(err);res.status(err.status||500).json({error:err.status?err.message:'Server error'})});
app.listen(Number(process.env.PORT)||4000,()=>console.log('Academy API listening'));
