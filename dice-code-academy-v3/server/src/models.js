import mongoose from 'mongoose';
const {Schema,model}=mongoose;
const applicationStatusChange = new Schema({
  from: { type: String, required: true },
  to: { type: String, required: true },
  changedAt: { type: Date, required: true },
}, { _id: false });
const cohortApplication = new Schema({
  cohort: { type: String, required: true },
  name: { type: String, required: true, maxlength: 80 },
  email: { type: String, required: true, maxlength: 200 },
  github: { type: String, required: true, maxlength: 39 },
  operatingSystem: { type: String, enum: ['Windows', 'macOS', 'Linux', 'Other'], required: true },
  timezone: { type: String, required: true, maxlength: 80 },
  goal: { type: String, required: true, maxlength: 1000 },
  reviewStatus: { type: String, enum: ['pending', 'contacted', 'accepted', 'waitlisted', 'declined'], default: 'pending' },
  reviewStatusHistory: { type: [applicationStatusChange], default: undefined },
  reviewNotes: { type: String, maxlength: 2000, default: '' },
  lastFollowUpAt: Date,
  previousFollowUps: { type: [Date], default: undefined },
  followUpDueDate: String,
}, { timestamps: true });
cohortApplication.index({ cohort: 1, email: 1 }, { unique: true });
cohortApplication.index({ cohort: 1, createdAt: -1, _id: -1 });
export const CohortApplication = model('AcademyCohortApplication', cohortApplication);
const certificateMailingAddress = new Schema({
  recipient: { type: String, required: true, maxlength: 100 },
  line1: { type: String, required: true, maxlength: 150 },
  line2: { type: String, maxlength: 150 },
  city: { type: String, required: true, maxlength: 100 },
  region: { type: String, maxlength: 100 },
  postalCode: { type: String, maxlength: 30 },
  country: { type: String, required: true, maxlength: 100 },
}, { _id: false });

export const User=model('AcademyUser',new Schema({name:{type:String,required:true},email:{type:String,required:true,unique:true,lowercase:true},passwordHash:{type:String,required:true},emailVerifiedAt:Date,signInAlerts:{type:Boolean,default:false},emailVerificationHash:{type:String,index:{sparse:true}},emailVerificationExpiresAt:Date,emailVerificationSentAt:Date,passwordResetHash:{type:String,index:{sparse:true}},passwordResetExpiresAt:Date,passwordResetSentAt:Date,sessionVersion:{type:Number,default:0},lastSignInAt:Date,previousSignInAt:Date,recentSignIns:{type:[Date],default:undefined},passwordChangedAt:Date,otherSessionsRevokedAt:Date,role:{type:String,enum:['student','instructor'],default:'student'},plan:{type:String,enum:['free','self','mentored'],default:'free'},manualPlan:{type:String,enum:['free','self','mentored']},stripeCustomerId:String,certificateMailingAddress:{type:certificateMailingAddress,select:false},certificateMailingVersion:{type:String,select:false},certificateMailedAt:{type:Date,select:false}},{timestamps:true}));
export const Progress=model('AcademyProgress',new Schema({user:{type:Schema.Types.ObjectId,ref:'AcademyUser',required:true},week:{type:Number,min:1,max:8,required:true},completed:{type:Boolean,default:false},capstoneChecks:{type:[String],default:undefined},labChecks:{type:[String],default:undefined}},{timestamps:true}));Progress.schema.index({user:1,week:1},{unique:true});
export const Lesson=model('AcademyLesson',new Schema({week:{type:Number,min:1,max:8,required:true},title:{type:String,required:true},content:{type:String,default:''},published:{type:Boolean,default:false}},{timestamps:true}));
const cohortSession = new Schema({ day: { type: String, required: true }, minutes: { type: Number, min: 1, required: true } }, { _id: false });
export const Cohort=model('AcademyCohort',new Schema({name:{type:String,required:true},startDate:{type:Date,required:true},capacity:{type:Number,default:10,max:10,min:1},filled:{type:Number,default:0,min:0},meetingUrl:{type:String,default:''},timezone:{type:String,default:'America/Chicago'},sessionDays:[String],sessionMinutes:Number,sessions:{type:[cohortSession],default:undefined}},{timestamps:true}));
export const Seat=model('AcademySeat',new Schema({cohort:{type:Schema.Types.ObjectId,ref:'AcademyCohort',required:true},user:{type:Schema.Types.ObjectId,ref:'AcademyUser',required:true}},{timestamps:true}));Seat.schema.index({cohort:1,user:1},{unique:true});
const projectGradeFields = {
  status: { type: String, enum: ['unsupported', 'inaccessible', 'missing', 'pending', 'passed', 'failed', 'incomplete'] },
  sha: String,
  runUrl: String,
  runAttempt: Number,
  failedJob: String,
  failedStep: String,
  checkedAt: Date,
};
const projectAutograde = new Schema({
  ...projectGradeFields,
  attempts: { type: [new Schema(projectGradeFields, { _id: false })], default: undefined },
}, { _id: false });
export const Submission=model('AcademySubmission',new Schema({user:{type:Schema.Types.ObjectId,ref:'AcademyUser',required:true},week:{type:Number,min:1,max:8,required:true},url:{type:String,required:true},notes:{type:String,default:''},feedback:{type:String,default:''},feedbackVersion:{type:Number,default:0},flaggedForFollowUp:{type:Boolean,default:false},status:{type:String,enum:['submitted','reviewed'],default:'submitted'},autograde:projectAutograde},{timestamps:true}));
Submission.schema.index({ user: 1, week: 1, createdAt: -1, _id: -1 });
export const Payment=model('AcademyPayment',new Schema({sessionId:{type:String,unique:true,required:true},requestId:{type:String,unique:true,sparse:true},paymentIntentId:{type:String,index:true},user:{type:Schema.Types.ObjectId,ref:'AcademyUser',required:true},plan:{type:String,enum:['self','mentored'],required:true},status:{type:String,enum:['pending','paid','failed','refunded'],default:'pending'}},{timestamps:true}));
