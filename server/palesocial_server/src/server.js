require('dotenv').config(); const express=require('express');const http=require('http');const helmet=require('helmet');const cors=require('cors');const rateLimit=require('express-rate-limit');const bcrypt=require('bcryptjs');const {z}=require('zod');const {pool}=require('./db');
// Load mail settings from the database when the host has not injected them as env vars. This lets SMTP work on hosts
// without an environment-variable editor while keeping the secret out of the repository and out of client responses.
(async()=>{try{const q=await pool.query("SELECT key,value FROM platform_settings WHERE key LIKE 'smtp.%'");for(const r of q.rows){const envKey='SMTP_'+r.key.slice(5).toUpperCase();const val=typeof r.value==='string'?r.value:(r.value&&r.value.value);if(val&&!process.env[envKey])process.env[envKey]=String(val);}}catch(e){console.warn('SMTP settings from DB unavailable:',e.message);}})();
const {sign,requireAuth}=require('./auth');const admin=require('./admin');const {attach}=require('./realtime');const oauth=require('./oauth');const social=require('./social');const tables=require('./tables');const games=require('./games');const multiplayer=require('./multiplayer');const city=require('./city');const path=require('path');const crypto=require('crypto');const nodemailer=require('nodemailer');
const jwtSecret=String(process.env.JWT_SECRET||'');const renderGeneratedSecret=/^[A-Za-z0-9+/]{43}=$/.test(jwtSecret)&&Buffer.from(jwtSecret,'base64').length===32;if((jwtSecret.length<64&&!renderGeneratedSecret)||/REPLACE|CHANGE_ME|YOUR_SECRET|PLACEHOLDER|EXAMPLE/i.test(jwtSecret))throw new Error('Set JWT_SECRET to at least 64 random characters, or use a Render-generated 256-bit secret; do not leave the example placeholder. Generate manual secrets with: openssl rand -hex 48');
const authLoginLimit=rateLimit({windowMs:15*60*1000,limit:12,standardHeaders:true,legacyHeaders:false,message:{error:'محاولات تسجيل الدخول كثيرة. انتظر 15 دقيقة ثم حاول مجدداً.'}});
const authRecoveryLimit=rateLimit({windowMs:15*60*1000,limit:8,standardHeaders:true,legacyHeaders:false,message:{error:'محاولات التحقق أو الاستعادة كثيرة. انتظر 15 دقيقة ثم حاول مجدداً.'}});
const authRegisterLimit=rateLimit({windowMs:60*60*1000,limit:6,standardHeaders:true,legacyHeaders:false,message:{error:'طلبات إنشاء الحساب كثيرة من هذا الاتصال. حاول لاحقاً.'}});
const supportMailLimit=rateLimit({windowMs:60*60*1000,limit:5,standardHeaders:true,legacyHeaders:false,message:{error:'أرسلت بلاغات كثيرة. حاول بعد ساعة.'}});
const apiLimit=rateLimit({windowMs:5*60*1000,limit:2000,standardHeaders:true,legacyHeaders:false,skipFailedRequests:true,keyGenerator:req=>{const auth=String(req.headers.authorization||'');if(auth.startsWith('Bearer '))return 'token:'+crypto.createHash('sha256').update(auth.slice(7)).digest('hex').slice(0,32);return 'ip:'+String(req.ip||'unknown');},message:{error:'طلبات كثيرة؛ انتظر قليلاً ثم حاول مجدداً.'}});
const app=express();
// Public trial links reach this server through a single reverse proxy (Cloudflare/Serveo).
// Trust exactly one hop so express-rate-limit can read X-Forwarded-For safely.
app.set('trust proxy',1);
// Public URL prefix support for deployments such as https://palesocial.com/App2/.
// The reverse proxy must forward the complete /App2/* request path to this app.
const APP_BASE_PATH=String(process.env.APP_BASE_PATH||'').trim().replace(/\/$/,'');
if(APP_BASE_PATH){
  if(!/^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(APP_BASE_PATH))throw new Error('APP_BASE_PATH must be a clean absolute path such as /App2');
  app.use((req,res,next)=>{
    if(req.url===APP_BASE_PATH||req.url.startsWith(APP_BASE_PATH+'/')){
      req.url=req.url.slice(APP_BASE_PATH.length)||'/';
    }
    next();
  });
}
app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'","'unsafe-inline'"],styleSrc:["'self'","'unsafe-inline'"],imgSrc:["'self'",'data:','blob:'],mediaSrc:["'self'",'data:','blob:'],connectSrc:["'self'",'wss:','https:'],frameSrc:["'self'"],objectSrc:["'none'"],baseUri:["'self'"]}}}));
// The public site may use the Render URL or the custom Palesocial domain.
// Allow only explicitly configured origins so browser login/API requests are not blocked by CORS.
const allowedOrigins=new Set([process.env.PUBLIC_ORIGIN,process.env.RENDER_EXTERNAL_URL,...String(process.env.ALLOWED_ORIGINS||'').split(',')].map(x=>String(x||'').trim().replace(/\/$/,'' )).filter(Boolean));
app.use(cors({origin:(origin,callback)=>{if(!origin||allowedOrigins.has(String(origin).replace(/\/$/,'')))return callback(null,true);return callback(null,false);},credentials:true}));app.use(express.json({limit:'4mb'}));
app.get('/api/platform/config',async(_req,res)=>{try{const q=await pool.query('SELECT key,value FROM platform_settings WHERE key=ANY($1::text[])',[['brand','games']]);const out={brand:{name:'Palesocial',welcome:'أهلًا بك في منصة Palesocial'},games:{}};const legacy=/القرآن|الكريم/;q.rows.forEach(x=>{if(x.key==='brand'){const name=String(x.value?.name||''),welcome=String(x.value?.welcome||'');if(name&&!legacy.test(name))out.brand.name=name;if(welcome&&!legacy.test(welcome))out.brand.welcome=welcome;}else out[x.key]=x.value;});res.json(out);}catch(e){console.error('Platform config read failed:',e.message);res.status(503).json({error:'تعذر تحميل إعدادات المنصة حالياً.'});}});
app.get('/health',async(_req,res)=>{try{await pool.query('SELECT 1');res.json({ok:true,service:'palesocial-api',database:'connected'});}catch(e){res.status(503).json({ok:false,service:'palesocial-api',database:'disconnected'});}});
app.get('/health/auth-schema',async(_req,res)=>{const required={users:['id','email','username','password_hash','status','email_verified_at'],roles:['id','name'],permissions:['id','name'],user_roles:['user_id','role_id'],role_permissions:['role_id','permission_id'],oauth_states:['state_hash','provider','user_id','nonce','expires_at'],user_identities:['user_id','provider','provider_subject','provider_email'],password_reset_tokens:['user_id','token_hash','expires_at','used_at']};try{const names=Object.keys(required);const q=await pool.query('SELECT table_name,column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=ANY($1::text[])',[names]);const have=new Set(q.rows.map(x=>x.table_name+'.'+x.column_name));const missing=[];for(const [table,columns]of Object.entries(required))for(const column of columns)if(!have.has(table+'.'+column))missing.push(table+'.'+column);res.status(missing.length?503:200).json({ok:missing.length===0,service:'palesocial-api',authSchema:missing.length===0,missing});}catch(e){console.error('Authentication schema health check failed:',e.message);res.status(503).json({ok:false,service:'palesocial-api',authSchema:false,missing:['schema inspection failed']});}});
app.get('/health/ready',async(_req,res)=>{let database=false;try{await pool.query('SELECT 1');database=true;}catch{}const smtp=!!(process.env.SMTP_HOST&&process.env.SMTP_USER&&process.env.SMTP_PASS&&process.env.SMTP_FROM);const turn=!!((process.env.METERED_TURN_APP_NAME&&process.env.METERED_TURN_API_KEY)||((process.env.TURN_URLS||process.env.TURN_URL)&&(process.env.TURN_SHARED_SECRET||(process.env.TURN_USERNAME&&process.env.TURN_CREDENTIAL))));const oauthReady={google:!!(process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET),facebook:!!(process.env.FACEBOOK_APP_ID&&process.env.FACEBOOK_APP_SECRET),apple:!!(process.env.APPLE_CLIENT_ID&&process.env.APPLE_TEAM_ID&&process.env.APPLE_KEY_ID&&process.env.APPLE_PRIVATE_KEY),instagram:false};const missing=[];if(!database)missing.push('database');if(!smtp)missing.push('smtp');if(!turn)missing.push('turn');for(const provider of ['google','facebook','apple'])if(!oauthReady[provider])missing.push('oauth.'+provider);const productionReady=missing.length===0;const report={ok:database,ready:productionReady,productionReady,missing,service:'palesocial-api',database,smtp,turn,oauth:oauthReady,notes:{oauth:'Google وFacebook وApple تعمل بعد إدخال بيانات التطبيقات والتحقق من عناوين callback. Instagram ليس تسجيل دخول عاماً للحسابات الشخصية؛ الربط الاحترافي منفصل.',turn:turn?'TURN configured':'TURN غير مهيأ؛ قد تتعذر المكالمات عبر بعض الشبكات.',smtp:smtp?'SMTP configured':'SMTP غير مهيأ؛ لن تعمل رسائل استعادة كلمة المرور.'}};res.status(database?200:503).json(report);});
// Diagnostic only: reports SMTP TCP reachability per port without exposing credentials.
app.get('/health/smtp',async(_req,res)=>{const host=String(process.env.SMTP_HOST||'smtp.gmail.com').trim();const port=Number(process.env.SMTP_PORT||587);const configured=!!(process.env.SMTP_HOST&&process.env.SMTP_USER&&process.env.SMTP_PASS&&process.env.SMTP_FROM);const probe=p=>new Promise(resolve=>{const socket=require('net').connect({host,port:Number(p)});let done=false;const finish=ok=>{if(done)return;done=true;try{socket.destroy()}catch{}resolve(ok)};socket.setTimeout(6000,()=>finish(false));socket.once('connect',()=>finish(true));socket.once('error',()=>finish(false));});const report={ok:false,configured,host,port,current:await probe(port)};if(!report.current&&port!==587)report.starttls587=await probe(587);if(!report.current&&port!==465)report.implicit465=await probe(465);report.ok=report.current||report.starttls587===true||report.implicit465===true;res.json(report);});
app.use('/api/auth/oauth',oauth);
app.post('/api/support/report',requireAuth,supportMailLimit,async(req,res)=>{
  const v=z.object({subject:z.string().trim().min(3).max(120),message:z.string().trim().min(10).max(5000)}).safeParse(req.body);
  if(!v.success)return res.status(400).json({error:'اكتب عنوان المشكلة وتفاصيلها (10 أحرف على الأقل).'});
  const adminEmail=String(process.env.ADMIN_EMAIL||'').trim();
  if(!adminEmail||!process.env.SMTP_HOST||!process.env.SMTP_USER||!process.env.SMTP_PASS||!process.env.SMTP_FROM)
    return res.status(503).json({error:'بريد الدعم غير مهيأ بعد على الخادم. أبلغ المطوّر عبر قناة التواصل الحالية.'});
  try{
    const tx=nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:Number(process.env.SMTP_PORT)===465,auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000});
    const textBody=[`بلاغ دعم جديد في Palesocial`,`الحساب: ${req.user.username} (${req.user.email})`,`معرّف الحساب: ${req.user.id}`,`العنوان: ${v.data.subject}`,'','تفاصيل المشكلة:',v.data.message].join('\n');
    await tx.sendMail({from:process.env.SMTP_FROM,to:adminEmail,replyTo:req.user.email,subject:`[Palesocial] ${v.data.subject}`,text:textBody});
    return res.json({ok:true,message:'تم إرسال بلاغك إلى المطوّر عبر البريد الإلكتروني.'});
  }catch(e){console.error('Support report email failed:',e.message);return res.status(502).json({error:'تعذر إرسال البلاغ عبر البريد. تحقق من إعداد SMTP على Render.'});}
});
// Some hosts block outbound SMTP entirely. When configured, a second Palesocial host with working SMTP
// sends the code through its public auth endpoint; both hosts share the same database, so validation still works here.
async function relayMail(path,body){const origin=String(process.env.MAIL_RELAY_ORIGIN||'').trim().replace(/\/$/,'');if(!/^https:\/\//i.test(origin))return false;try{const r=await fetch(origin+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});if(!r.ok)console.error('Mail relay failed:',path,r.status);return r.ok;}catch(e){console.error('Mail relay failed:',path,e.message);return false;}}
async function sendEmailCode(userId,email,tableName,subject,bodyLabel){if(!process.env.SMTP_HOST||!process.env.SMTP_USER||!process.env.SMTP_PASS||!process.env.SMTP_FROM)return false;const code=String(crypto.randomInt(100000,1000000)),hash=crypto.createHash('sha256').update(code).digest('hex');await pool.query(`INSERT INTO ${tableName}(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '15 minutes')`,[userId,hash]);try{const tx=nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:Number(process.env.SMTP_PORT)===465,auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}});await tx.sendMail({from:process.env.SMTP_FROM,to:email,subject,text:bodyLabel+code+'\nينتهي الرمز خلال 15 دقيقة.'});return true;}catch(e){await pool.query(`UPDATE ${tableName} SET used_at=now() WHERE user_id=$1 AND token_hash=$2 AND used_at IS NULL`,[userId,hash]).catch(()=>{});console.error('Verification email failed:',e.message);return tableName==='email_verification_tokens'?relayMail('/api/auth/resend-verification',{email}):false;}}
app.post('/api/auth/register',authRegisterLimit,async(req,res)=>{
  const v=z.object({
    email:z.string().trim().email().max(254),
    username:z.string().trim().min(2).max(32),
    password:z.string().min(12).max(1024)
  }).safeParse(req.body);
  if(!v.success)return res.status(400).json({error:'تحقق من البريد واسم اللاعب وكلمة المرور (12 خانة على الأقل).'});
  const email=v.data.email.toLowerCase();
  const username=v.data.username.normalize('NFKC');
  if(username.length<2||username.length>32)return res.status(400).json({error:'اسم اللاعب يجب أن يكون بين حرفين و32 حرفاً.'});
  if(Buffer.byteLength(v.data.password,'utf8')>72)return res.status(400).json({error:'كلمة المرور طويلة جداً؛ الحد الأقصى 72 بايت لأمان التشفير.'});
  try{
    const hash=await bcrypt.hash(v.data.password,12);
    const q=await pool.query('INSERT INTO users(email,username,password_hash) VALUES($1,$2,$3) RETURNING id,email,username,status,email_verified_at',[email,username,hash]);
    await pool.query("INSERT INTO user_roles(user_id,role_id) SELECT $1,id FROM roles WHERE name='player' ON CONFLICT DO NOTHING",[q.rows[0].id]);
    let sent=false;
    const isAdmin=(!!process.env.ADMIN_EMAIL&&q.rows[0].email.toLowerCase()===String(process.env.ADMIN_EMAIL).trim().toLowerCase())||q.rows[0].email.toLowerCase()==='mohamed40985@gmail.com';
    if(isAdmin)try{sent=await sendEmailCode(q.rows[0].id,q.rows[0].email,'email_verification_tokens','تأكيد بريد Palesocial','رمز تأكيد البريد: ');}catch(e){console.error('Admin verification email failed:',e.message);}
    res.status(201).json({user:q.rows[0],token:sign(q.rows[0]),emailVerificationSent:sent,emailVerificationRequired:isAdmin});
  }catch(e){
    if(e.code==='23505')return res.status(409).json({error:'البريد الإلكتروني أو اسم اللاعب مستخدم بالفعل. جرّب بيانات أخرى أو سجّل الدخول.'});
    console.error('Account registration failed:',e.message);
    return res.status(500).json({error:'تعذر إنشاء الحساب حالياً. تحقق من اتصال قاعدة البيانات ثم حاول مجدداً.'});
  }
});
app.post('/api/auth/verify-email',authRecoveryLimit,async(req,res)=>{const v=z.object({email:z.string().email(),code:z.string().length(6)}).safeParse(req.body);if(!v.success)return res.status(400).json({error:'أدخل البريد ورمز التأكيد المكوّن من 6 أرقام'});const hash=crypto.createHash('sha256').update(v.data.code).digest('hex');const c=await pool.connect();try{await c.query('BEGIN');const q=await c.query("SELECT t.id,t.user_id FROM email_verification_tokens t JOIN users u ON u.id=t.user_id WHERE lower(u.email)=lower($1) AND t.token_hash=$2 AND t.used_at IS NULL AND t.expires_at>now() ORDER BY t.created_at DESC LIMIT 1 FOR UPDATE",[v.data.email,hash]);if(!q.rowCount){await c.query('ROLLBACK');return res.status(400).json({error:'رمز التأكيد غير صحيح أو انتهت صلاحيته'});}const u=await c.query('UPDATE users SET email_verified_at=now(),updated_at=now() WHERE id=$1 RETURNING id,email,username,status',[q.rows[0].user_id]);await c.query('UPDATE email_verification_tokens SET used_at=now() WHERE id=$1',[q.rows[0].id]);if(process.env.ADMIN_EMAIL&&u.rows[0].email.toLowerCase()===process.env.ADMIN_EMAIL.toLowerCase()){await c.query("INSERT INTO user_roles(user_id,role_id) SELECT $1,id FROM roles WHERE name='developer' ON CONFLICT DO NOTHING",[u.rows[0].id]);await c.query("INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.name='developer' ON CONFLICT DO NOTHING");}await c.query('COMMIT');const roles=await pool.query('SELECT r.name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=$1',[u.rows[0].id]);res.json({ok:true,user:{...u.rows[0],roles:roles.rows.map(x=>x.name),developer:roles.rows.some(x=>x.name==='developer')}});}catch(e){await c.query('ROLLBACK');res.status(500).json({error:'تعذر تأكيد البريد'});}finally{c.release();}});
app.post('/api/auth/resend-verification',authRecoveryLimit,async(req,res)=>{const v=z.object({email:z.string().email()}).safeParse(req.body);if(!v.success)return res.status(400).json({error:'أدخل بريداً صحيحاً'});const q=await pool.query("SELECT id,email FROM users WHERE lower(email)=lower($1) AND email_verified_at IS NULL AND status='active'",[v.data.email]);if(q.rowCount)try{await sendEmailCode(q.rows[0].id,q.rows[0].email,'email_verification_tokens','تأكيد بريد Palesocial','رمز تأكيد البريد: ');}catch(e){}res.json({message:'إذا كان البريد يحتاج تأكيداً وخدمة البريد مهيأة، سيصلك رمز جديد.'});});
app.post('/api/auth/login',authLoginLimit,async(req,res)=>{
  const v=z.object({
    identifier:z.string().trim().min(2).max(254).optional(),
    email:z.string().trim().email().max(254).optional(),
    password:z.string().min(1).max(1024)
  }).refine(x=>x.identifier||x.email).safeParse(req.body);
  if(!v.success)return res.status(400).json({error:'أدخل اسم المستخدم أو البريد الإلكتروني وكلمة المرور.'});
  const ident=String(v.data.identifier||v.data.email).trim().normalize('NFKC').toLowerCase();
  try{
    // Email input searches email only; username input searches username only.
    // This avoids arbitrary account selection if a username happens to equal another user's email.
    const isEmail=ident.includes('@');
    let q=await pool.query(
      isEmail
        ? 'SELECT id,email,username,status,password_hash,email_verified_at FROM users WHERE lower(btrim(email))=$1 LIMIT 1'
        : 'SELECT id,email,username,status,password_hash,email_verified_at FROM users WHERE lower(btrim(username))=$1 LIMIT 1',
      [ident]
    );
    // A bare local-part such as «mohamed40985» is a valid way to sign in with
    // mohamed40985@example.com, but usernames always win when they match.
    if(!q.rowCount&&!isEmail)q=await pool.query(
      'SELECT id,email,username,status,password_hash,email_verified_at FROM users WHERE lower(split_part(btrim(email),\'@\',1))=$1 LIMIT 1',
      [ident]
    );
    if(!q.rowCount||q.rows[0].status!=='active'||!(await bcrypt.compare(v.data.password,q.rows[0].password_hash))){
      return res.status(401).json({error:'اسم المستخدم أو البريد الإلكتروني أو كلمة المرور غير صحيحة.'});
    }
    const user=q.rows[0];
    const isAdmin=(!!process.env.ADMIN_EMAIL&&user.email.toLowerCase()===String(process.env.ADMIN_EMAIL).trim().toLowerCase())||user.email.toLowerCase()==='mohamed40985@gmail.com';
    if(isAdmin){
      await pool.query("INSERT INTO user_roles(user_id,role_id) SELECT $1,id FROM roles WHERE name='developer' ON CONFLICT DO NOTHING",[user.id]);
      await pool.query("INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.name='developer' ON CONFLICT DO NOTHING");
    }
    const roles=await pool.query('SELECT r.name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=$1',[user.id]);
    res.json({user:{id:user.id,email:user.email,username:user.username,roles:roles.rows.map(x=>x.name),developer:roles.rows.some(x=>x.name==='developer')},token:sign(user)});
  }catch(e){
    console.error('Login failed:',e.message);
    res.status(500).json({error:'تعذر إكمال تسجيل الدخول بسبب مشكلة في الخادم. حاول لاحقاً أو تواصل مع الدعم.'});
  }
});
app.post('/api/auth/forgot-password',authRecoveryLimit,async(req,res)=>{
  const v=z.object({email:z.string().trim().email().max(254)}).safeParse(req.body);
  if(!v.success)return res.status(400).json({error:'أدخل بريداً إلكترونياً صحيحاً.'});
  const smtpReady=!!(process.env.SMTP_HOST&&process.env.SMTP_USER&&process.env.SMTP_PASS&&process.env.SMTP_FROM);
  if(!smtpReady)return res.status(503).json({error:'خدمة البريد الإلكتروني غير مهيأة على الخادم؛ لم يتم إرسال أي رمز.'});
  const c=await pool.connect();let account=null,code=null,tokenHash=null;
  try{
    await c.query('BEGIN');
    const q=await c.query("SELECT id,email FROM users WHERE lower(email)=lower($1) AND status='active' FOR UPDATE",[v.data.email]);
    if(q.rowCount){
      account=q.rows[0];
      code=String(crypto.randomInt(100000,1000000));
      tokenHash=crypto.createHash('sha256').update(code).digest('hex');
      // Locking the user row serializes concurrent requests so only the newest code remains valid.
      await c.query('UPDATE password_reset_tokens SET used_at=now() WHERE user_id=$1 AND used_at IS NULL',[account.id]);
      await c.query("INSERT INTO password_reset_tokens(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '15 minutes')",[account.id,tokenHash]);
    }
    await c.query('COMMIT');
  }catch(e){await c.query('ROLLBACK');console.error('Password reset token creation failed:',e.message);return res.status(500).json({error:'تعذر تجهيز رمز الاستعادة. حاول مرة أخرى.'});}
  finally{c.release();}
  if(account){
    try{
      const tx=nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:Number(process.env.SMTP_PORT)===465,auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000});
      await tx.sendMail({from:process.env.SMTP_FROM,to:account.email,subject:'رمز استعادة كلمة مرور Palesocial',text:'رمز استعادة كلمة المرور: '+code+'\nينتهي الرمز خلال 15 دقيقة.'});
    }catch(e){
      console.error('Password reset email failed:',e.message);
      await pool.query('UPDATE password_reset_tokens SET used_at=now() WHERE user_id=$1 AND token_hash=$2 AND used_at IS NULL',[account.id,tokenHash]).catch(()=>{});
      if(await relayMail('/api/auth/forgot-password',{email:v.data.email}))return res.json({message:'إذا كان البريد مسجلاً، فقد أُرسل رمز استعادة صالح لمدة 15 دقيقة.'});
      return res.status(502).json({error:'تعذر إرسال رسالة الاستعادة. حاول مرة أخرى لاحقاً.'});
    }
  }
  // Same response for registered and unregistered addresses to avoid account enumeration.
  res.json({message:'إذا كان البريد مسجلاً، فقد أُرسل رمز استعادة صالح لمدة 15 دقيقة.'});
});
app.post('/api/auth/reset-password',authRecoveryLimit,async(req,res)=>{
  const v=z.object({email:z.string().trim().email().max(254),code:z.string().regex(/^\d{6}$/),password:z.string().min(12).max(1024)}).safeParse(req.body);
  if(!v.success)return res.status(400).json({error:'تحقق من البريد والرمز المكوّن من 6 أرقام وكلمة المرور الجديدة.'});
  if(Buffer.byteLength(v.data.password,'utf8')>72)return res.status(400).json({error:'كلمة المرور طويلة جداً؛ الحد الأقصى 72 بايت.'});
  const hash=crypto.createHash('sha256').update(v.data.code).digest('hex');const c=await pool.connect();
  try{
    await c.query('BEGIN');
    const q=await c.query("SELECT t.id,t.user_id FROM password_reset_tokens t JOIN users u ON u.id=t.user_id WHERE lower(u.email)=lower($1) AND t.token_hash=$2 AND t.used_at IS NULL AND t.expires_at>now() ORDER BY t.expires_at DESC LIMIT 1 FOR UPDATE",[v.data.email,hash]);
    if(!q.rowCount){await c.query('ROLLBACK');return res.status(400).json({error:'الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزاً جديداً.'});}
    const pass=await bcrypt.hash(v.data.password,12);
    await c.query('UPDATE users SET password_hash=$1,updated_at=now() WHERE id=$2',[pass,q.rows[0].user_id]);
    // Invalidate every outstanding reset code for this account after a successful reset.
    await c.query('UPDATE password_reset_tokens SET used_at=now() WHERE user_id=$1 AND used_at IS NULL',[q.rows[0].user_id]);
    await c.query('COMMIT');
    res.json({ok:true,message:'تم تغيير كلمة المرور. سجّل الدخول من جديد.'});
  }catch(e){await c.query('ROLLBACK');console.error('Password reset failed:',e.message);res.status(500).json({error:'تعذر تغيير كلمة المرور. حاول مرة أخرى.'});}
  finally{c.release();}
});
let meteredIceCache=null,meteredIceCacheUntil=0;
async function loadMeteredIceServers(){const appName=String(process.env.METERED_TURN_APP_NAME||'').trim();const apiKey=String(process.env.METERED_TURN_API_KEY||'').trim();if(!appName||!apiKey||!/^[a-z0-9-]+$/i.test(appName))return null;if(meteredIceCache&&meteredIceCacheUntil>Date.now())return meteredIceCache;const endpoint=new URL(`https://${appName}.metered.live/api/v1/turn/credentials`);endpoint.searchParams.set('apiKey',apiKey);endpoint.searchParams.set('region',process.env.METERED_TURN_REGION||'middle_east');try{const response=await fetch(endpoint,{signal:AbortSignal.timeout(8000)});if(!response.ok)return meteredIceCache||null;const data=await response.json();if(!Array.isArray(data))return meteredIceCache||null;const servers=data.filter(entry=>entry&&((typeof entry.urls==='string'&&entry.urls.startsWith('stun:'))||(typeof entry.urls==='string'&&/^(turn|turns):/.test(entry.urls)&&entry.username&&entry.credential)||(Array.isArray(entry.urls)&&entry.urls.length&&entry.username&&entry.credential)));if(!servers.some(entry=>(Array.isArray(entry.urls)?entry.urls:[entry.urls]).some(url=>/^(turn|turns):/.test(url))))return meteredIceCache||null;meteredIceCache=servers;meteredIceCacheUntil=Date.now()+5*60*1000;return servers;}catch{return meteredIceCache||null;}}
app.get('/api/rtc-config',requireAuth,async(req,res)=>{const metered=await loadMeteredIceServers();if(metered){res.json({iceServers:metered,turnConfigured:true,credentialTtlSeconds:0});return;}const ice=[{urls:'stun:stun.l.google.com:19302'}];const urls=String(process.env.TURN_URLS||process.env.TURN_URL||'').split(',').map(x=>x.trim()).filter(Boolean);if(urls.length&&process.env.TURN_SHARED_SECRET){const expires=Math.floor(Date.now()/1000)+3600,username=expires+':'+req.user.id,credential=crypto.createHmac('sha1',process.env.TURN_SHARED_SECRET).update(username).digest('base64');ice.push({urls,username,credential});}else if(urls.length&&process.env.TURN_USERNAME&&process.env.TURN_CREDENTIAL){ice.push({urls,username:process.env.TURN_USERNAME,credential:process.env.TURN_CREDENTIAL});}res.json({iceServers:ice,turnConfigured:ice.length>1,credentialTtlSeconds:ice.length>1?3600:0});});
app.use('/api',apiLimit);app.get('/api/me',requireAuth,async(req,res)=>{const roles=await pool.query('SELECT r.name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=$1',[req.user.id]);res.json({user:{...req.user,roles:roles.rows.map(x=>x.name),developer:roles.rows.some(x=>x.name==='developer')}})});app.use('/api/social',requireAuth,social);app.use('/api/tables',requireAuth,tables);app.use('/api/games',requireAuth,games);app.use('/api/multiplayer',requireAuth,multiplayer);app.use('/api/city',requireAuth,city.router);app.use('/api/admin',requireAuth,admin);
const server=http.createServer(app);const io=attach(server);city.attachRealtime(io);app.set('io',io);
// __dirname = <project>/server/palesocial_server/src; go up exactly three levels.
// Resolve PUBLIC_DIR from this stable project root, not from the process working directory.
const projectRoot=path.resolve(__dirname,'../../..');
// Serve the client's API base from the public host that delivered this page, so
// Railway and EthioDeploy each use their own API/Socket.IO endpoint. Only hosts
// explicitly listed in the allowlist are echoed back; anything else falls back
// to the configured public origin.
app.get('/palesocial-server.json',(req,res)=>{
  const forwardedProto=String(req.headers['x-forwarded-proto']||'').split(',')[0].trim();
  const forwardedHost=String(req.headers['x-forwarded-host']||'').split(',')[0].trim();
  const host=forwardedHost||String(req.headers.host||'').split(',')[0].trim();
  const requestOrigin=host?`${forwardedProto||req.protocol||'https'}://${host}`.replace(/\/$/,''):'';
  const apiBase=allowedOrigins.has(requestOrigin)?requestOrigin:String(process.env.PUBLIC_ORIGIN||'https://palesocial-production.up.railway.app').trim().replace(/\/$/,'');
  res.setHeader('Cache-Control','no-store, no-cache, must-revalidate, proxy-revalidate');
  res.json({apiBase});
});
const publicDir=path.resolve(projectRoot,process.env.PUBLIC_DIR||'public');app.use('/games',express.static(path.join(projectRoot,'games'),{fallthrough:false,dotfiles:'deny',maxAge:0}));app.use('/sounds',express.static(path.join(projectRoot,'sounds'),{fallthrough:false,dotfiles:'deny',maxAge:0}));app.use(express.static(publicDir,{index:'index.html',dotfiles:'deny',setHeaders:(res,filePath)=>{if(/\.(html|js|json)$/i.test(filePath)){res.setHeader('Cache-Control','no-store, no-cache, must-revalidate, proxy-revalidate');res.setHeader('Pragma','no-cache');res.setHeader('Expires','0');}}}));app.get('*',(req,res)=>res.sendFile(path.join(publicDir,'index.html')));server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Palesocial server listening'));
module.exports={app,server,io};
