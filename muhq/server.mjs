import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {getD2LCalendar} from './calendar-feed.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const personal=process.argv.includes('--personal');
const dir = process.env.DATA_DIR || join(root, 'data',...(personal?['personal']:[]));
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(join(dir, 'muhq.db'));
db.exec(`PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, password TEXT NOT NULL, state TEXT NOT NULL DEFAULT '{}', revision INTEGER NOT NULL DEFAULT 0); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);`);
if(personal)db.prepare("INSERT OR IGNORE INTO users(email,salt,password) VALUES('personal@local.invalid','','')").run();
const digest = token => createHash('sha256').update(token).digest('hex');
const send = (res, status, value) => {res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
const cookie = (res, token, age) => res.setHeader('Set-Cookie', `muhq=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${process.env.COOKIE_SECURE==='1'?'; Secure':''}`);
const tokenOf = req => (req.headers.cookie || '').match(/(?:^|;\s*)muhq=([a-f0-9]{64})(?:;|$)/)?.[1];
function userOf(req) {if(personal)return db.prepare("SELECT * FROM users WHERE email='personal@local.invalid'").get();const token=tokenOf(req);return token && db.prepare('SELECT users.* FROM sessions JOIN users ON users.id=sessions.user_id WHERE token=? AND expires>?').get(digest(token),Date.now());}
async function body(req) {if (!(req.headers['content-type']||'').startsWith('application/json')) throw Object.assign(new Error('JSON required'),{status:415});let data='';for await(const chunk of req){data+=chunk;if(data.length>2_000_000)throw Object.assign(new Error('Request too large'),{status:413});}try{return JSON.parse(data);}catch{throw Object.assign(new Error('Invalid JSON'),{status:400});}}
const attempts=new Map();
function rate(req){const ip=req.socket.remoteAddress;const now=Date.now();for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);const a=attempts.get(ip)||{count:0,until:now+60_000};a.count++;attempts.set(ip,a);return a.count<=20;}
const assets={'/':'index.html','/app.js':'app.js','/planner.js':'planner.js','/focus.js':'focus.js','/study.js':'study.js','/commitments.js':'commitments.js','/routine.js':'routine.js','/progress.js':'progress.js','/quick-add.js':'quick-add.js','/holidays.js':'holidays.js','/style.css':'style.css','/manifest.webmanifest':'manifest.webmanifest','/icon.svg':'icon.svg','/fonts/IBMPlexSans_400Regular.ttf':'fonts/IBMPlexSans_400Regular.ttf','/fonts/IBMPlexSans_700Bold.ttf':'fonts/IBMPlexSans_700Bold.ttf'};
const mime={html:'text/html',js:'text/javascript',css:'text/css',webmanifest:'application/manifest+json',svg:'image/svg+xml',ttf:'font/ttf'};
const server=http.createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self' https:; style-src 'self'; script-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");try{
 const path=new URL(req.url,'http://localhost').pathname;
 if(personal&&!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(req.headers.host||''))return send(res,403,{error:'Personal mode is available only on this computer.'});
 if(req.method==='GET' && assets[path]){const file=assets[path];res.writeHead(200,{'Content-Type':mime[file.split('.').at(-1)]+'; charset=utf-8','Cache-Control':'no-cache'});return res.end(readFileSync(join(root,'public',file)));}
 if(!path.startsWith('/api/'))return send(res,404,{error:'Not found'});
 if(req.method!=='GET' && req.headers.origin && new URL(req.headers.origin).host!==req.headers.host)return send(res,403,{error:'Origin not allowed'});
 if(req.method==='POST' && ['/api/register','/api/login'].includes(path)){
  if(personal)return send(res,403,{error:'Personal mode does not require an account.'});
  if(!rate(req))return send(res,429,{error:'Too many attempts. Try again in a minute.'});
  const {email,password}=await body(req);const name=String(email||'').trim().toLowerCase();
  if(!/^\S+@\S+\.\S+$/.test(name)||name.length>254||typeof password!=='string'||password.length<10||password.length>128)return send(res,400,{error:'Enter a valid email and a password of 10–128 characters.'});
  let user=db.prepare('SELECT * FROM users WHERE email=?').get(name);
  if(path==='/api/register'){if(user)return send(res,409,{error:'Account already exists'});const salt=randomBytes(16).toString('hex');const hash=scryptSync(password,salt,64).toString('hex');db.prepare('INSERT INTO users(email,salt,password) VALUES(?,?,?)').run(name,salt,hash);user=db.prepare('SELECT * FROM users WHERE email=?').get(name);}
  else {const hash=scryptSync(password,user?.salt||'invalid-account',64);if(!user||!timingSafeEqual(hash,Buffer.from(user.password,'hex')))return send(res,401,{error:'Incorrect email or password'});}
  const token=randomBytes(32).toString('hex');db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),user.id,Date.now()+7*86400_000);cookie(res,token,7*86400);return send(res,200,{email:user.email,state:JSON.parse(user.state),revision:user.revision});
 }
 const user=userOf(req);if(!user)return send(res,401,{error:'Sign in first'});
 if(path==='/api/logout'&&req.method==='POST'){db.prepare('DELETE FROM sessions WHERE token=?').run(digest(tokenOf(req)));cookie(res,'',0);return send(res,200,{ok:true});}
 if(path==='/api/state'&&req.method==='GET')return send(res,200,{email:personal?'Personal workspace':user.email,personal,state:JSON.parse(user.state),revision:user.revision});
 if(path==='/api/d2l-feed'&&req.method==='POST'){
  if(!personal)return send(res,403,{error:'D2L server refresh is available in personal mode.'});
  if(!rate(req))return send(res,429,{error:'Too many refreshes. Try again shortly.'});
  const {url}=await body(req);try{
   const text=await getD2LCalendar(url,fetch,['kennesaw.view.usg.edu',...(process.env.D2L_FEED_HOSTS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)]);
   return send(res,200,{text});
  }catch{return send(res,400,{error:'Calendar unavailable. Use the D2L subscription link or import an ICS file.'});}
 }
 if(path==='/api/state'&&req.method==='PUT'){const {state,revision}=await body(req);if(!state||!Array.isArray(state.tasks)||state.tasks.length>5000||!Number.isInteger(revision))return send(res,400,{error:'Invalid planner data'});const result=db.prepare('UPDATE users SET state=?,revision=revision+1 WHERE id=? AND revision=?').run(JSON.stringify(state),user.id,revision);if(!result.changes)return send(res,409,{error:'Another device saved changes. Export your backup and reload before editing.'});return send(res,200,{revision:revision+1});}
 return send(res,404,{error:'Not found'});
 }catch(err){if(!res.headersSent)send(res,err.status||500,{error:err.status?err.message:'Server error'});if(!err.status)console.error(err);}});
if(process.argv.includes('--init')){console.log('Database ready');db.close();}else server.listen(Number(process.env.PORT||3000),personal?'127.0.0.1':process.env.HOST||'127.0.0.1',()=>console.log('MuHQ running on port '+(process.env.PORT||3000)));
