const http=require("http"),fs=require("fs"),path=require("path"),crypto=require("crypto");
const PORT=process.env.PORT||3000,ROOT=__dirname,PUB=path.join(ROOT,"public"),DATA=path.join(ROOT,"data");
const UF=path.join(DATA,"users.json"),TF=path.join(DATA,"tasks.json"),sessions=new Map(),COOKIE="studyflow_session",AGE=7*864e5;
fs.mkdirSync(DATA,{recursive:true});for(const f of [UF,TF])if(!fs.existsSync(f))fs.writeFileSync(f,"[]");
const read=f=>{try{let x=JSON.parse(fs.readFileSync(f));return Array.isArray(x)?x:[]}catch{return[]}},write=(f,x)=>fs.writeFileSync(f,JSON.stringify(x,null,2));
const clean=(x,n)=>typeof x==="string"?x.trim().slice(0,n):"";
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8"};
function send(res,s,d,extra={}){res.writeHead(s,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...extra});res.end(JSON.stringify(d))}
function cookies(req){let o={};(req.headers.cookie||"").split(";").forEach(v=>{let i=v.indexOf("=");if(i>0)o[v.slice(0,i).trim()]=decodeURIComponent(v.slice(i+1).trim())});return o}
function cookie(t,max=AGE){return `${COOKIE}=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.floor(max/1000)}`}
function body(req){return new Promise((ok,no)=>{let s="";req.on("data",c=>{s+=c;if(s.length>1e6)no(Error("Too large"))});req.on("end",()=>{try{ok(s?JSON.parse(s):{})}catch{no(Error("Invalid JSON"))}});req.on("error",no)})}
function me(req){let t=cookies(req)[COOKIE],v=sessions.get(t);if(!v||v.expires<Date.now()){sessions.delete(t);return null}v.expires=Date.now()+AGE;return read(UF).find(u=>u.id===v.uid)||null}
function pub(u){return{id:u.id,name:u.name,email:u.email}}
function hash(p,s=crypto.randomBytes(16).toString("hex")){return{salt:s,hash:crypto.scryptSync(p,s,64).toString("hex")}}
function verify(p,u){let a=crypto.scryptSync(p,u.salt,64),b=Buffer.from(u.passwordHash,"hex");return a.length===b.length&&crypto.timingSafeEqual(a,b)}
const cats=["Assignment","Study","Exam","Project","Personal"],priorities=["Low","Medium","High"];
async function api(req,res,url){
 let p=url.pathname;
 if(req.method==="GET"&&p==="/api/health")return send(res,200,{ok:true});
 if(req.method==="GET"&&p==="/api/auth/me"){let u=me(req);return send(res,200,{user:u?pub(u):null})}
 if(req.method==="POST"&&p==="/api/auth/register"){
  let b=await body(req),name=clean(b.name,60),email=clean(b.email,120).toLowerCase(),password=typeof b.password==="string"?b.password:"";
  if(name.length<2)return send(res,400,{error:"Enter your name (at least 2 characters)."});
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return send(res,400,{error:"Enter a valid email address."});
  if(password.length<8)return send(res,400,{error:"Password must be at least 8 characters."});
  let users=read(UF);if(users.some(u=>u.email===email))return send(res,409,{error:"An account with this email already exists."});
  let h=hash(password),u={id:crypto.randomUUID(),name,email,salt:h.salt,passwordHash:h.hash,createdAt:Date.now()};users.push(u);write(UF,users);
  let t=crypto.randomBytes(32).toString("hex");sessions.set(t,{uid:u.id,expires:Date.now()+AGE});return send(res,201,{user:pub(u)},{"Set-Cookie":cookie(t)});
 }
 if(req.method==="POST"&&p==="/api/auth/login"){
  let b=await body(req),email=clean(b.email,120).toLowerCase(),u=read(UF).find(x=>x.email===email);
  if(!u||!verify(typeof b.password==="string"?b.password:"",u))return send(res,401,{error:"Incorrect email or password."});
  let t=crypto.randomBytes(32).toString("hex");sessions.set(t,{uid:u.id,expires:Date.now()+AGE});return send(res,200,{user:pub(u)},{"Set-Cookie":cookie(t)});
 }
 if(req.method==="POST"&&p==="/api/auth/logout"){let t=cookies(req)[COOKIE];if(t)sessions.delete(t);return send(res,200,{ok:true},{"Set-Cookie":cookie("",0)})}
 if(!p.startsWith("/api/"))return send(res,404,{error:"Not found"});
 let u=me(req);if(!u)return send(res,401,{error:"Please sign in again."});
 let all=read(TF),mine=all.filter(t=>t.userId===u.id);
 if(p==="/api/tasks"&&req.method==="GET")return send(res,200,{tasks:mine.sort((a,b)=>b.createdAt-a.createdAt)});
 if(p==="/api/tasks"&&req.method==="POST"){
  let b=await body(req),title=clean(b.title,120);if(!title)return send(res,400,{error:"Task title is required."});
  let t={id:crypto.randomUUID(),userId:u.id,title,description:clean(b.description,500),category:cats.includes(b.category)?b.category:"Study",priority:priorities.includes(b.priority)?b.priority:"Medium",dueDate:/^\d{4}-\d{2}-\d{2}$/.test(b.dueDate||"")?b.dueDate:"",done:false,createdAt:Date.now(),updatedAt:Date.now()};
  all.push(t);write(TF,all);return send(res,201,{task:t});
 }
 if(p==="/api/tasks/completed"&&req.method==="DELETE"){write(TF,all.filter(t=>t.userId!==u.id||!t.done));return send(res,200,{ok:true})}
 let m=p.match(/^\/api\/tasks\/([a-f0-9-]+)$/i);if(m){let i=all.findIndex(t=>t.id===m[1]&&t.userId===u.id);if(i<0)return send(res,404,{error:"Task not found."});
  if(req.method==="DELETE"){all.splice(i,1);write(TF,all);return send(res,200,{ok:true})}
  if(req.method==="PUT"){let b=await body(req),t=all[i];if(b.title!==undefined){let x=clean(b.title,120);if(!x)return send(res,400,{error:"Title cannot be empty."});t.title=x}
   if(b.description!==undefined)t.description=clean(b.description,500);if(cats.includes(b.category))t.category=b.category;if(priorities.includes(b.priority))t.priority=b.priority;
   if(b.dueDate!==undefined)t.dueDate=/^\d{4}-\d{2}-\d{2}$/.test(b.dueDate||"")?b.dueDate:"";if(b.done!==undefined)t.done=!!b.done;t.updatedAt=Date.now();write(TF,all);return send(res,200,{task:t})}
 }
 return send(res,404,{error:"API route not found."})
}
const server=http.createServer(async(req,res)=>{let url=new URL(req.url,`http://${req.headers.host||"localhost"}`);try{if(url.pathname.startsWith("/api/"))return await api(req,res,url);
 let p=decodeURIComponent(url.pathname==="/"?"/index.html":url.pathname),f=path.resolve(PUB,"."+p);if(!f.startsWith(PUB+path.sep)&&f!==path.join(PUB,"index.html")){res.writeHead(403);return res.end("Forbidden")}
 fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);return res.end("Not found")}res.writeHead(200,{"Content-Type":mime[path.extname(f)]||"application/octet-stream"});res.end(d)})}catch(e){console.error(e);send(res,500,{error:"Server error"})}});
server.listen(PORT,()=>console.log(`StudyFlow Pro 2.0: http://localhost:${PORT}`));