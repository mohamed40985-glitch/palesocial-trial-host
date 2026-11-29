require('dotenv').config(); const express=require('express');const http=require('http');const helmet=require('helmet');const cors=require('cors');const rateLimit=require('express-rate-limit');const bcrypt=require('bcryptjs');const {z}=require('zod');const {pool}=require('./db');const {sign,requireAuth}=require('./auth');const admin=require('./admin');const {attach}=require('./realtime');const oauth=require('./oauth');const social=require('./social');const tables=require('./tables');const games=require('./games');const multiplayer=require('./multiplayer');const path=require('path');const crypto=require('crypto');const nodemailer=require('nodemailer');
const jwtSecret=String(process.env.JWT_SECRET||'');const renderGeneratedSecret=/^[A-Za-z0-9+/]{43}=$/.test(jwtSecret)&&Buffer.from(jwtSecret,'base64').length===32;if((jwtSecret.length<64&&!renderGeneratedSecret)||/REPLACE|CHANGE_ME|YOUR_SECRET|PLACEHOLDER|EXAMPLE/i.test(jwtSecret))throw new Error('Set JWT_SECRET to at least 64 random characters, or use a Render-generated 256-bit secret; do not leave the example placeholder. Generate manual secrets with: openssl rand -hex 48');
const authLoginLimit=rateLimit({windowMs:15*60*1000,limit:12,standardHeaders:true,legacyHeaders:false,message:{error:'محاولات تسجيل الدخول كثيرة. انتظر 15 دقيقة ثم حاول مجدداً.'}});
const authRecoveryLimit=rateLimit({windowMs:15*60*1000,limit:8,standardHeaders:true,legacyHeaders:false,message:{error:'محاولات التحقق أو الاستعادة كثيرة. انتظر 15 دقيقة ثم حاول مجدداً.'}});
const authRegisterLimit=rateLimit({windowMs:60*60*1000,limit:6,standardHeaders:true,legacyHeaders:false,message:{error:'طلبات إنشاء الحساب كثيرة من هذا الاتصال. حاول لاحقاً.'}});
const app=express();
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
app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'","'unsafe-inline'"],styleSrc:["'self'","'unsafe-inline'"],imgSrc:["'self'",'data:','blob:'],mediaSrc:["'self'",'data:','blob:'],connectSrc:["'self'",'wss:','https:'],frameSrc:["'self'"],objectSrc:["'none'"],baseUri:["'self'"]}}}));app.use(cors({origin:process.env.PUBLIC_ORIGIN,credentials:true}));app.use(express.json({limit:'4mb'}));app.use(rateLimit({windowMs:15*60*1000,limit:300,standardHeaders:true,legacyHeaders:false}));
app.get('/api/platform/config',async(_req,res)=>{const q=await pool.query('SELECT key,value FROM platform_settings WHERE key=ANY($1::text[])',['brand','games']);const out={brand:{name:'Palesocial',welcome:'أهلًا بك في منصة Palesocial'},games:{}};const legacy=/القرآن|الكريم/;q.rows.forEach(x=>{if(x.key==='brand'){const name=String(x.value?.name||''),welcome=String(x.value?.welcome||'');if(name&&!legacy.test(name))out.brand.name=name;if(welcome&&!legacy.test(welcome))out.brand.welcome=welcome;}else out[x.key]=x.value;});res.json(out);});
app.get('/health',async(_req,res)=>{try{await pool.query('SELECT 1');res.json({ok:true,service:'palesocial-api',database:'connected'});}catch(e){res.status(503).json({ok:false,service:'palesocial-api',database:'disconnected'});}});
app.get('/health/ready',async(_req,res)=>{let database=false;try{await pool.query('SELECT 1');database=true;}catch{}const smtp=!!(process.env.SMTP_HOST&&process.env.SMTP_USER&&process.env.SMTP_PASS&&process.env.SMTP_FROM);const turn=!!((process.env.METERED_TURN_APP_NAME&&process.env.METERED_TURN_API_KEY)||((process.env.TURN_URLS||process.env.TURN_URL)&&(process.env.TURN_SHARED_SECRET||(process.env.TURN_USERNAME&&process.env.TURN_CREDENTIAL))));const oauthReady={google:!!(process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET),facebook:!!(process.env.FACEBOOK_APP_ID&&process.env.FACEBOOK_APP_SECRET),apple:!!(process.env.APPLE_CLIENT_ID&&process.env.APPLE_TEAM_ID&&process.env.APPLE_KEY_ID&&process.env.APPLE_PRIVATE_KEY),instagram:false};const missing=[];if(!database)missing.push('database');if(!smtp)missing.push('smtp');if(!turn)missing.push('turn');for(const provider of ['google','facebook','apple'])if(!oauthReady[provider])missing.push('oauth.'+provider);const productionReady=missing.length===0;const report={ok:database,ready:productionReady,productionReady,missing,service:'palesocial-api',database,smtp,turn,oauth:oauthReady,notes:{oauth:'Google وFacebook وApple تعمل بعد إدخال بيانات التطبيقات والتحقق من عناوين callback. Instagram ليس تسجيل دخول عاماً للحسابات الشخصية؛ الربط الاحترافي منفصل.',turn:turn?'TURN configured':'TURN غير مهيأ؛ قد تتعذر المكالمات عبر بعض الشبكات.',smtp:smtp?'SMTP configured':'SMTP غير مهيأ؛ لن تعمل رسائل استعادة كلمة المرور.'}};res.status(database?200:503).json(report);});
app.use('/api/auth/oauth',oauth);
async function sendEmailCode(userId,email,tableName,subject,bodyLabel){if(!process.env.SMTP_HOST||!process.env.SMTP_USER||!process.env.SMTP_PASS||!process.env.SMTP_FROM)return false;const code=String(crypto.randomInt(100000,1000000)),hash=crypto.createHash('sha256').update(code).digest('hex');await pool.query(`INSERT INTO ${tableName}(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '15 minutes')`,[userId,hash]);const tx=nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:Number(process.env.SMTP_PORT)===465,auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}});await tx.sendMail({from:process.env.SMTP_FROM,to:email,subject,text:bodyLabel+code+'\nينتهي الرمز خلال 15 دقيقة.'});return true;}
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
    const isAdmin=!!process.env.ADMIN_EMAIL&&q.rows[0].email.toLowerCase()===String(process.env.ADMIN_EMAIL).trim().toLowerCase();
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
    const q=await pool.query(
      isEmail
        ? 'SELECT id,email,username,status,password_hash,email_verified_at FROM users WHERE lower(btrim(email))=$1 LIMIT 1'
        : 'SELECT id,email,username,status,password_hash,email_verified_at FROM users WHERE lower(btrim(username))=$1 LIMIT 1',
      [ident]
    );
    if(!q.rowCount||q.rows[0].status!=='active'||!(await bcrypt.compare(v.data.password,q.rows[0].password_hash))){
      return res.status(401).json({error:'اسم المستخدم أو البريد الإلكتروني أو كلمة المرور غير صحيحة.'});
    }
    const user=q.rows[0];
    const isAdmin=!!process.env.ADMIN_EMAIL&&user.email.toLowerCase()===String(process.env.ADMIN_EMAIL).trim().toLowerCase();
    if(isAdmin&&user.email_verified_at){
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
      return res.status(502).json({error:'تعذر إرسال رسالة الاستعادة. تحقق من إعدادات البريد لدى الاستضافة ثم حاول مجدداً.'});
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
app.get('/api/me',requireAuth,async(req,res)=>{const roles=await pool.query('SELECT r.name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=$1',[req.user.id]);res.json({user:{...req.user,roles:roles.rows.map(x=>x.name),developer:roles.rows.some(x=>x.name==='developer')}})});app.use('/api/social',requireAuth,social);app.use('/api/tables',requireAuth,tables);app.use('/api/games',requireAuth,games);app.use('/api/multiplayer',requireAuth,multiplayer);app.use('/api/admin',requireAuth,admin);
const server=http.createServer(app);const io=attach(server);app.set('io',io);
// __dirname = <project>/server/palesocial_server; go up exactly two levels.
// Resolve PUBLIC_DIR from this stable project root, not from cPanel's working directory.
const projectRoot=__dirname;
const publicDir=path.resolve(projectRoot,process.env.PUBLIC_DIR||'public');app.use('/games',express.static(path.join(projectRoot,'games'),{fallthrough:false,dotfiles:'deny',maxAge:0}));app.use('/sounds',express.static(path.join(projectRoot,'sounds'),{fallthrough:false,dotfiles:'deny',maxAge:0}));app.use(express.static(publicDir,{index:'index.html',dotfiles:'deny',setHeaders:(res,filePath)=>{if(/\.(html|js|json)$/i.test(filePath)){res.setHeader('Cache-Control','no-store, no-cache, must-revalidate, proxy-revalidate');res.setHeader('Pragma','no-cache');res.setHeader('Expires','0');}}}));app.get('*',(req,res)=>res.sendFile(path.join(publicDir,'index.html')));server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Palesocial server listening'));
module.exports={app,server,io};
