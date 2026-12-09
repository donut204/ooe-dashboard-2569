"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");
const index=read("index.html"),ai=read("ai-tutor.html"),podcast=read("podcast.html");
const core=read("assets/ooe-i18n.js"),adapter=read("assets/ooe-page-i18n.js");
const mock={location:{search:"",pathname:"/",hash:""},document:{documentElement:{lang:"th"}},localStorage:{getItem:()=>null,setItem:()=>{}}};
new Function("window",core)(mock);
const I=mock.OOEI18n;
test("shared GR and GS labels match approved Thai and English strings",()=>{
 I.setLanguage("th",{persist:false,updateQuery:false});
 assert.equal(I.t("nav.gs"),"รายวิชารอบแผนวันอาทิตย์ GS");
 assert.equal(I.t("nav.gr"),"รายวิชานอกแผน GR");
 I.setLanguage("en",{persist:false,updateQuery:false});
 assert.equal(I.t("nav.gs"),"SuperReplacement Course GS");
 assert.equal(I.t("nav.gr"),"Replacement Course GR");
});
test("every dashboard contains consistent GS/GR navigation targets and text",()=>{
 assert.match(index,/data-type="GS" type="button" data-i18n="nav.gs">รายวิชารอบแผนวันอาทิตย์ GS<\/button>/);
 assert.match(index,/data-type="GR" type="button" data-i18n="nav.gr">รายวิชานอกแผน GR<\/button>/);
 for(const [html,selected] of [[ai,"ai-tutor.html"],[podcast,"podcast.html"]]){
  assert.match(html,/<a class="tab" href="index.html#GS">รายวิชารอบแผนวันอาทิตย์ GS<\/a>/);
  assert.match(html,/<a class="tab" href="index.html#GR">รายวิชานอกแผน GR<\/a>/);
  assert.ok(html.includes('class="tab active" href="'+selected+'"'));
  assert.doesNotMatch(html,/>หน้า GS<\/a>|>หน้า GR<\/a>/);
 }
});
test("page translation adapter has exact English mappings and preserves Thai originals",()=>{
 const start=adapter.indexOf("const D={"),end=adapter.indexOf("\nconst patterns=",start);
 assert.ok(start>=0&&end>start);
 const dict=new Function(adapter.slice(start,end)+"\nreturn D;")();
 assert.equal(dict["รายวิชารอบแผนวันอาทิตย์ GS"],"SuperReplacement Course GS");
 assert.equal(dict["รายวิชานอกแผน GR"],"Replacement Course GR");
 assert.match(adapter,/I.getLanguage\(\)==='en'\?translate\(trimmed\):trimmed/);
 assert.match(adapter,/const raw=originals.has\(node\)\?originals.get\(node\):node.nodeValue/);
});
test("AI Tutor and Podcast mobile menus fit long names and bypass stale adapter cache",()=>{
 for(const html of [ai,podcast]){
  assert.match(html,/assets\/ooe-page-i18n\.js\?v=20261209-nav-all-pages-v1/);
  assert.match(html,/\.page-tabs \.tab\{min-width:0;height:auto;min-height:42px/);
  assert.match(html,/@media\(max-width:650px\)\{\.page-tabs\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
  assert.match(html,/\.page-tabs \.tab\{width:100%;min-width:0;min-height:48px/);
 }
});
test("all data sources, manual reference date, score helper and inline scripts remain unchanged",()=>{
 for(const [html,gid] of [[index,"131857057"],[ai,"223035731"],[podcast,"149082930"]]){
  assert.ok(html.includes("gid="+gid+"&single=true&output=csv"));
  assert.match(html,/ข้อมูลอ้างอิง ณ วันที่ 01\/12\/2569/);
  for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)){
   if(m[1].trim())assert.doesNotThrow(()=>new Function(m[1]));
  }
 }
 assert.match(core,/const REFERENCE_DATE='2026-12-01'/);
 assert.match(ai,/assets\/ooe-course-score\.js\?v=20261130-dga241-shared-v1/);
 assert.match(podcast,/assets\/ooe-course-score\.js\?v=20261130-dga241-shared-v1/);
 assert.doesNotThrow(()=>new Function(adapter));
});
