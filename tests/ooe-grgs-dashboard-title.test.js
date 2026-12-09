"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
const langSrc=fs.readFileSync(path.join(root,"assets/ooe-i18n.js"),"utf8");
const inline=html.match(/<script>\s*\nconst CSV_URL=[\s\S]*?<\/script>/)?.[0].replace(/^<script>/,"").replace(/<\/script>$/,"");
const from=inline.indexOf("function syncPageIdentity(){");
const to=inline.indexOf("\nfunction progressLabel(",from);
assert.ok(from>=0&&to>from,"syncPageIdentity extracted");
const titleSource=inline.slice(from,to);
const windowMock={
  location:{search:"",pathname:"/",hash:""},
  document:{documentElement:{lang:"th"}},
  localStorage:{getItem:()=>null,setItem:()=>{}}
};
new Function("window",langSrc)(windowMock);
const i18n=windowMock.OOEI18n;
function actualHeading(type){
 const nodes={pageTitle:{textContent:""}},doc={title:""};
 new Function("activeType","t","$","document",titleSource+"\nsyncPageIdentity();")(
   type,(key,v)=>i18n.t(key,v),name=>nodes[name],doc);
 return {heading:nodes.pageTitle.textContent,title:doc.title};
}
test("GR Thai heading equals OWNER-approved wording on render and browser tab",()=>{
 i18n.setLanguage("th",{persist:false,updateQuery:false});
 assert.deepEqual(actualHeading("GR"),{
   heading:"Dashboard รายวิชานอกแผน GR",
   title:"Dashboard รายวิชานอกแผน GR | OOE 2569"
 });
});
test("GS Thai heading equals OWNER-approved Sunday-plan wording",()=>{
 i18n.setLanguage("th",{persist:false,updateQuery:false});
 assert.deepEqual(actualHeading("GS"),{
   heading:"Dashboard รายวิชารอบแผนวันอาทิตย์ GS",
   title:"Dashboard รายวิชารอบแผนวันอาทิตย์ GS | OOE 2569"
 });
});
test("switching to English uses translated GR/GS labels and tab titles",()=>{
 i18n.setLanguage("en",{persist:false,updateQuery:false});
 assert.deepEqual(actualHeading("GR"),{
   heading:"Non-Plan GR Course Dashboard",
   title:"Non-Plan GR Course Dashboard | OOE 2026"
 });
 assert.deepEqual(actualHeading("GS"),{
   heading:"Sunday-Plan GS Course Dashboard",
   title:"Sunday-Plan GS Course Dashboard | OOE 2026"
 });
});
test("HTML fallback is new GR title and i18n cache tag changes",()=>{
 assert.match(html,/<h1 id="pageTitle">Dashboard รายวิชานอกแผน GR<\/h1>/);
 assert.match(html,/assets\/ooe-i18n\.js\?v=20261209-gs-sunday-plan-v1/);
 assert.doesNotMatch(html,/<h1 id="pageTitle">Dashboard รายวิชา GR<\/h1>/);
 assert.match(inline,/syncPageIdentity\(\)/);
});
test("scope remains title-only: published CSV, KPI, filter and GR/GS view logic retained",()=>{
 assert.match(html,/gid=131857057&single=true&output=csv/);
 assert.match(inline,/setKpis\(grCourses\|\|rows\)/);
 assert.match(inline,/syncGsControls\(rows\)/);
 assert.match(inline,/if\(gsViewMode==='course'\)renderGsCourseTable\(rows\)/);
 assert.match(inline,/GR_VIEW\.groupCourses\(typeRows\(\)\)/);
 assert.doesNotThrow(()=>new Function(inline));
 assert.doesNotThrow(()=>new Function(langSrc));
});

// OWNER keeps the four GS section headings exactly as displayed; only the top banner changes.
test("GS section labels remain unchanged across both languages",()=>{
 i18n.setLanguage("th",{persist:false,updateQuery:false});
 assert.match(html,/ข้อมูลระดับ Profile — GS/);
 assert.equal(i18n.t("chart.title",{type:"GS"}),"ผลการตรวจแยกตามคณะ — GS");
 assert.equal(i18n.t("donut.title",{type:"GS"}),"สัดส่วนความคืบหน้าของเนื้อหา — GS");
 assert.equal(i18n.t("detail.title",{type:"GS",semester:i18n.t("table.semesterValue")}),"รายละเอียดรายวิชา GS 1/2569");
 i18n.setLanguage("en",{persist:false,updateQuery:false});
 assert.equal(i18n.t("chart.title",{type:"GS"}),"Review Results by Faculty — GS");
 assert.equal(i18n.t("donut.title",{type:"GS"}),"Content Progress Distribution — GS");
 assert.equal(i18n.t("detail.title",{type:"GS",semester:i18n.t("table.semesterValue")}),"GS Course Details 1/2026");
});
