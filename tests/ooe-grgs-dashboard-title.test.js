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
   heading:"Dashboard Replacement Course GR",
   title:"Dashboard Replacement Course GR | OOE 2026"
 });
 assert.deepEqual(actualHeading("GS"),{
   heading:"Dashboard SuperReplacement Course GS",
   title:"Dashboard SuperReplacement Course GS | OOE 2026"
 });
});
test("HTML fallback is new GR title and i18n cache tag changes",()=>{
 assert.match(html,/<h1 id="pageTitle">Dashboard รายวิชานอกแผน GR<\/h1>/);
 assert.match(html,/assets\/ooe-i18n\.js\?v=20261209-gr-replacement-v5/);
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

// OWNER 09/12/2569: GS headings use Sunday-plan wording in TH and SuperReplacement in EN.
test("all four GS section labels follow the new approved wording in both languages",()=>{
 i18n.setLanguage("th",{persist:false,updateQuery:false});
 assert.match(html,/id="gsProfileHeading">ข้อมูลระดับ Profile รายวิชารอบแผนวันอาทิตย์ GS<\/strong>/);
 assert.match(html,/aria-label="ข้อมูลระดับ Profile รายวิชารอบแผนวันอาทิตย์ GS"/);
 assert.match(inline,/th:\{heading:'ข้อมูลระดับ Profile รายวิชารอบแผนวันอาทิตย์ GS'/);
 assert.equal(i18n.t("chart.title.GS"),"ผลการตรวจแยกตามคณะ — แผนวันอาทิตย์ GS");
 assert.equal(i18n.t("donut.title.GS"),"สัดส่วนความคืบหน้าของเนื้อหา — แผนวันอาทิตย์ GS");
 assert.equal(i18n.t("detail.title.GS",{semester:i18n.t("table.semesterValue")}),"รายละเอียดรายวิชารอบแผนวันอาทิตย์ GS 1/2569");
 i18n.setLanguage("en",{persist:false,updateQuery:false});
 assert.match(inline,/en:\{heading:'Profile Summary — SuperReplacement Course GS'/);
 assert.equal(i18n.t("chart.title.GS"),"Review Results by Faculty — SuperReplacement Course GS");
 assert.equal(i18n.t("donut.title.GS"),"Content Progress Distribution — SuperReplacement Course GS");
 assert.equal(i18n.t("detail.title.GS",{semester:i18n.t("table.semesterValue")}),"SuperReplacement Course GS Details 1/2026");
});
test("GS and GR render their own section title translations without changing business data",()=>{
 assert.match(inline,/\$\('chartTitle'\)\.textContent=t\('chart.title.'\+activeType\)/);
 assert.match(inline,/\$\('donutTitle'\)\.textContent=t\('donut.title.'\+activeType\)/);
 assert.match(inline,/\$\('detailTitle'\)\.textContent=t\('detail.title.'\+activeType,\{semester:t\('table.semesterValue'\)\}\)/);
 i18n.setLanguage("th",{persist:false,updateQuery:false});
 assert.equal(i18n.t("chart.title.GR"),"ผลการตรวจแยกตามคณะ — นอกแผน GR");
 assert.equal(i18n.t("donut.title.GR"),"สัดส่วนความคืบหน้าของเนื้อหา — นอกแผน GR");
 assert.equal(i18n.t("detail.title.GR",{semester:i18n.t("table.semesterValue")}),"รายละเอียดรายวิชานอกแผน GR 1/2569");
 i18n.setLanguage("en",{persist:false,updateQuery:false});
 assert.equal(i18n.t("chart.title.GR"),"Review Results by Faculty — Replacement Course GR");
 assert.equal(i18n.t("donut.title.GR"),"Content Progress Distribution — Replacement Course GR");
 assert.equal(i18n.t("detail.title.GR",{semester:i18n.t("table.semesterValue")}),"Replacement Course GR Details 1/2026");
});

// OWNER 09/12: GS and GR navigation labels must match selected course group without changing tab wiring.
test("GS and GR navigation buttons show approved names in Thai and English",()=>{
 i18n.setLanguage("th",{persist:false,updateQuery:false});
 assert.equal(i18n.t("nav.gs"),"รายวิชารอบแผนวันอาทิตย์ GS");
 assert.equal(i18n.t("nav.gr"),"รายวิชานอกแผน GR");
 assert.match(html,/<button class="tab" data-type="GS" type="button" data-i18n="nav.gs">รายวิชารอบแผนวันอาทิตย์ GS<\/button>/);
 assert.match(html,/<button class="tab" data-type="GR" type="button" data-i18n="nav.gr">รายวิชานอกแผน GR<\/button>/);
 i18n.setLanguage("en",{persist:false,updateQuery:false});
 assert.equal(i18n.t("nav.gs"),"SuperReplacement Course GS");
 assert.equal(i18n.t("nav.gr"),"Replacement Course GR");
 assert.match(html,/data-i18n="nav.aiTutor">AI Tutor<\/a>/);
 assert.match(html,/data-i18n="nav.podcast">Podcast<\/a>/);
});
test("GS/GR navigation remains connected and longer labels fit two-column mobile grid",()=>{
 assert.match(inline,/document.querySelectorAll\('\.tab'\)\.forEach\(b=>b.addEventListener\('click'/);
 assert.match(inline,/b\.dataset\.type/);
 assert.match(html,/\.page-tabs\{flex-wrap:wrap\}/);
 assert.match(html,/@media\(max-width:650px\)\{\.page-tabs\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
 assert.match(html,/\.page-tabs \.tab\{min-width:0;height:auto;min-height:42px/);
});

// OWNER 09/12: GR section headings mirror the GS naming system, without altering shared GS strings.
test("GR Profile heading and page names mirror GS in Thai and English",()=>{
 i18n.setLanguage("th",{persist:false,updateQuery:false});
 assert.match(inline,/I18N\.getLanguage\(\)==='th'\?'ข้อมูลระดับ Profile รายวิชานอกแผน GR':'Profile Summary — Replacement Course GR'/);
 assert.equal(i18n.t("page.dashboardCourse.GR"),"Dashboard รายวิชานอกแผน GR");
 assert.equal(i18n.t("chart.title.GR"),"ผลการตรวจแยกตามคณะ — นอกแผน GR");
 assert.equal(i18n.t("donut.title.GR"),"สัดส่วนความคืบหน้าของเนื้อหา — นอกแผน GR");
 assert.equal(i18n.t("detail.title.GR",{semester:i18n.t("table.semesterValue")}),"รายละเอียดรายวิชานอกแผน GR 1/2569");
 i18n.setLanguage("en",{persist:false,updateQuery:false});
 assert.equal(i18n.t("page.dashboardCourse.GR"),"Dashboard Replacement Course GR");
 assert.equal(i18n.t("page.documentTitle.GR"),"Dashboard Replacement Course GR | OOE 2026");
 assert.equal(i18n.t("chart.title.GR"),"Review Results by Faculty — Replacement Course GR");
 assert.equal(i18n.t("donut.title.GR"),"Content Progress Distribution — Replacement Course GR");
 assert.equal(i18n.t("detail.title.GR",{semester:i18n.t("table.semesterValue")}),"Replacement Course GR Details 1/2026");
 assert.equal(i18n.t("nav.gr"),"Replacement Course GR");
});
