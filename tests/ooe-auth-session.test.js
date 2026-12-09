"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"..","auth.js"),"utf8");
const htmlPages=["index.html","ai-tutor.html","podcast.html","login.html"];
const ABC="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function enc64(raw){
 let result="";
 for(let i=0;i<raw.length;i+=3){
  const a=raw.charCodeAt(i), b=i+1<raw.length?raw.charCodeAt(i+1):0,c=i+2<raw.length?raw.charCodeAt(i+2):0;
  result+=ABC[a>>2]+ABC[((a&3)<<4)|(b>>4)]+(i+1<raw.length?ABC[((b&15)<<2)|(c>>6)]:"=")+(i+2<raw.length?ABC[c&63]:"=");
 }
 return result;
}
function dec64(raw){
 let bits=0,acc=0,result="";
 for(const c of raw.replace(/=/g,"")){
  const n=ABC.indexOf(c);if(n<0)throw Error("invalid base64");
  acc=(acc<<6)|n;bits+=6;
  if(bits>=8){bits-=8;result+=String.fromCharCode((acc>>bits)&255);}
 }
 return result;
}
function createHarness({expiresIn=1800,tokenPresent=true,email="test@spu.ac.th",aud="test-id"}={}){
 let clock=1700000000000;
 const tokens=new Map(),timers=new Map(),handlers={},stats={prompts:0,buttons:0,redirects:[],disabled:0};
 let timerId=0, googleCallback=null;
 const localStorage={getItem:k=>tokens.get(k)||null,setItem:(k,v)=>tokens.set(k,String(v)),removeItem:k=>tokens.delete(k)};
 const sessionItems=new Map();
 const sessionStorage={getItem:k=>sessionItems.get(k)||null,setItem:(k,v)=>sessionItems.set(k,String(v)),removeItem:k=>sessionItems.delete(k)};
 function token(offset,override={}){
  const payload={aud:"test-id",exp:Math.floor(clock/1000)+offset,email:"test@spu.ac.th",email_verified:true,hd:"spu.ac.th",...override};
  return enc64("{}").replace(/=/g,"")+"."+enc64(JSON.stringify(payload)).replace(/=/g,"")+".signature";
 }
 if(tokenPresent)tokens.set("cred",token(expiresIn,{email,aud}));
 class Element {
  constructor(tag){this.tag=tag;this.id="";this.children=[];this.parent=null;this.style={};this.dataset={};this.attrs={};this.hidden=false;this.textContent="";}
  appendChild(el){el.parent=this;this.children.push(el);return el;}
  setAttribute(k,v){this.attrs[k]=v;}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
  querySelector(selector){const id=selector[0]==="#"?selector.slice(1):null;const scan=(node)=>{if(node.id===id)return node;for(const c of node.children){const found=scan(c);if(found)return found}return null};return scan(this);}
 }
 const body=new Element("body");
 const document={
  body,readyState:"complete",visibilityState:"visible",visibilityListeners:{},
  documentElement:{classList:{remove(){},add(){}}},
  getElementById:id=>body.querySelector("#"+id),
  createElement:tag=>new Element(tag),
  addEventListener(name,callback){(handlers["doc:"+name]??=[]).push(callback)}
 };
 const location={pathname:"/ooe-dashboard-2569/index.html",search:"?lang=th",hash:"#GR",replace(url){stats.redirects.push(url)}};
 const google={accounts:{id:{
  initialize(opts){googleCallback=opts.callback},
  prompt(notify){stats.prompts++;if(notify)notify({isNotDisplayed:()=>false,isSkippedMoment:()=>true,isDismissedMoment:()=>false})},
  renderButton(){stats.buttons++},
  disableAutoSelect(){stats.disabled++}
 }}};
 const window={
  OOE_AUTH_CONFIG:{googleClientId:"test-id",allowedDomain:"spu.ac.th",storageKey:"cred"},
  google,addEventListener(name,callback){(handlers["win:"+name]??=[]).push(callback)}
 };
 const setTimeoutFake=(fn,ms)=>{const id=++timerId;timers.set(id,{fn,ms});return id};
 const clearTimeoutFake=id=>timers.delete(id);
 const FakeDate={now:()=>clock};
 new Function("window","document","location","localStorage","sessionStorage","setTimeout","clearTimeout","Date","atob",source)(
  window,document,location,localStorage,sessionStorage,setTimeoutFake,clearTimeoutFake,FakeDate,dec64
 );
 const flush=async()=>{for(let i=0;i<10;i++)await Promise.resolve()};
 const nextTimer=()=>[...timers.entries()][0];
 return {
  auth:window.OOEAuth,document,location,stats,timers,token,tokens,flush,nextTimer,
  advance(ms){clock+=ms},setVisibility(value){document.visibilityState=value;(handlers["doc:visibilitychange"]||[]).forEach(fn=>fn())},
  async runNextTimer(){const item=nextTimer();assert.ok(item,"timer scheduled");timers.delete(item[0]);clock+=item[1].ms;await item[1].fn();await flush()},
  resume(){(handlers["win:pageshow"]||[]).forEach(fn=>fn())},
  signInFresh(offset=3600){assert.ok(googleCallback,"GIS callback initialized");googleCallback({credential:token(offset)})},
  googleButtonReady(){return !!document.getElementById("ooeSessionRecoveryGoogle")}
 };
}
test("valid Google ID token keeps dashboard open and schedules proactive renewal",()=>{
 const h=createHarness({expiresIn:3600});h.auth.requireAuth();
 assert.equal(h.stats.redirects.length,0);assert.ok(h.auth.getUser());
 const next=h.nextTimer();assert.ok(next);assert.equal(next[1].ms,3000000);
});
test("hiding a tab cancels renewal and never causes logout during long absence",async()=>{
 const h=createHarness({expiresIn:1800});h.auth.requireAuth();h.setVisibility("hidden");
 assert.equal(h.timers.size,0);h.advance(4*3600*1000);h.resume();await h.flush();
 assert.equal(h.stats.redirects.length,0);assert.equal(h.stats.prompts,0);
 assert.equal(h.auth.getUser(),null);
});
test("failed One Tap while ID token is valid retries, never redirects early",async()=>{
 const h=createHarness({expiresIn:900});h.auth.requireAuth();assert.ok(h.nextTimer());
 await h.runNextTimer();
 assert.equal(h.stats.prompts,1);assert.equal(h.stats.redirects.length,0);
 assert.ok(h.auth.getUser());const retry=h.nextTimer();
 assert.ok(retry);assert.equal(retry[1].ms,120000);
});
test("expired background session recovers in place with blocking Google button and keeps hash",async()=>{
 const h=createHarness({expiresIn:60});h.auth.requireAuth();h.setVisibility("hidden");h.advance(3*3600*1000);
 h.setVisibility("visible");await h.flush();
 assert.equal(h.stats.redirects.length,0);
 assert.equal(h.auth.getUser(),null);
 assert.ok(h.googleButtonReady());assert.equal(h.stats.buttons,1);
 assert.equal(h.location.hash,"#GR");
 assert.equal(h.document.getElementById("ooeSessionRecovery").attrs["aria-modal"],"true");
});
test("fresh valid Google credential unlocks same dashboard without navigating",async()=>{
 const h=createHarness({expiresIn:-10});h.auth.requireAuth();await h.flush();
 assert.ok(h.googleButtonReady());assert.equal(h.stats.redirects.length,0);
 h.signInFresh();await h.flush();
 assert.ok(h.auth.getUser());assert.equal(h.document.getElementById("ooeSessionRecovery"),null);
 assert.equal(h.location.hash,"#GR");assert.equal(h.stats.redirects.length,0);
});
test("expired token never counts as signed in, invalid audience remains rejected",async()=>{
 const h=createHarness({expiresIn:-10,aud:"wrong-id"});h.auth.requireAuth();await h.flush();
 assert.equal(h.auth.getUser(),null);assert.ok(h.googleButtonReady());assert.equal(h.stats.redirects.length,0);
});
test("first-time visitor without credential is sent to login with page/hash preserved",()=>{
 const h=createHarness({tokenPresent:false});h.auth.requireAuth();
 assert.equal(h.stats.redirects.length,1);assert.match(h.stats.redirects[0],/^login\.html\?next=/);
 assert.ok(h.stats.redirects[0].includes("%23GR"));
});
test("explicit logout clears credential, disables auto-select and goes to login",()=>{
 const h=createHarness();h.auth.requireAuth();h.auth.logout();
 assert.equal(h.auth.getUser(),null);assert.equal(h.stats.disabled,1);assert.equal(h.stats.redirects[0],"login.html");
});
test("all four entry points use cache-busted auth and preserve source data/scores",()=>{
 for(const file of htmlPages){
  const html=fs.readFileSync(path.join(__dirname,"..",file),"utf8");
  assert.match(html,/src="auth\.js\?v=20261209-session-continuity-v1"/);
 }
 for(const [file,gid] of [["index.html","131857057"],["ai-tutor.html","223035731"],["podcast.html","149082930"]]){
  const html=fs.readFileSync(path.join(__dirname,"..",file),"utf8");
  assert.ok(html.includes("gid="+gid+"&single=true&output=csv"));
  assert.match(html,/ข้อมูลอ้างอิง ณ วันที่ 01\/12\/2569/);
 }
 assert.doesNotThrow(()=>new Function(source));
});
