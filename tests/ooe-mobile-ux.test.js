"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");
const pages=["index.html","ai-tutor.html","podcast.html"];
const mobileCss=read("assets/ooe-mobile-ux.css");
const mobileJs=read("assets/ooe-mobile-cards.js");

test("all dashboard pages load the shared Mobile UX stylesheet and presentation helper",()=>{
  for(const page of pages){
    const html=read(page);
    assert.match(html,/assets\/ooe-mobile-ux\.css\?v=20261210-mobile-ux-v1/);
    assert.match(html,/assets\/ooe-mobile-cards\.js\?v=20261210-mobile-ux-v1/);
    assert.ok(html.indexOf("ooe-mobile-ux.css")<html.indexOf("<\/head>"));
    assert.ok(html.indexOf("ooe-mobile-cards.js")<html.indexOf("<\/body>"));
  }
});

test("mobile filter controls are wrapped without replacing or renaming existing controls",()=>{
  assert.match(mobileJs,/appendChild\(node\)/);
  assert.match(mobileJs,/ooe-mobile-filter-body/);
  assert.match(mobileJs,/aria-controls/);
  assert.match(mobileJs,/aria-expanded/);
  for(const page of pages){
    const html=read(page);
    for(const id of ["facultyFilter","statusFilter","searchBox","refreshBtn","resetBtn"]){
      assert.ok(html.includes('id="'+id+'"'),page+" must retain #"+id);
    }
  }
  assert.match(mobileCss,/\.filters\.is-collapsed \.ooe-mobile-filter-body\{display:none\}/);
  assert.match(mobileCss,/@media\(max-width:380px\)/);
});

test("mobile table cards use translated header labels and update after rerender",()=>{
  assert.match(mobileJs,/querySelectorAll\('thead th'\)/);
  assert.match(mobileJs,/dataset\.mobileLabel/);
  assert.match(mobileJs,/new root\.MutationObserver/);
  assert.match(mobileJs,/characterData:true/);
  assert.match(mobileJs,/ooe-mobile-profile-view-row/);
  assert.match(mobileJs,/ooe-mobile-placeholder-cell/);
  assert.match(mobileCss,/content:attr\(data-mobile-label\)/);
  assert.match(mobileCss,/\.table-wrap table\{[\s\S]*?min-width:0!important/);
  assert.match(mobileCss,/\.table-wrap table tbody\{\s*display:grid/);
});

test("course, Profile and faculty-group rows retain their existing row classes and actions",()=>{
  assert.match(mobileJs,/faculty-group-row/);
  assert.match(mobileJs,/gs-faculty-group-row/);
  assert.match(mobileJs,/course-group-row/);
  assert.match(mobileJs,/gs-course-row/);
  assert.match(mobileJs,/profile-row/);
  assert.match(mobileJs,/gs-profile-row/);
  assert.match(mobileJs,/profile-flat-row/);
  assert.match(mobileCss,/\.tree-toggle,\.gs-tree-toggle/);
  assert.match(mobileCss,/\.advice-btn/);
  for(const page of pages){
    const html=read(page);
    assert.match(html,/data-gs-mode|data-profile-status|data-status-filter/);
  }
});

test("KPI and Profile summary layouts use compact two-column mobile grids",()=>{
  assert.match(mobileCss,/\.kpis\{[\s\S]*?repeat\(2,minmax\(0,1fr\)\)!important/);
  assert.match(mobileCss,/\.kpi-grid-v2\{[\s\S]*?repeat\(2,minmax\(0,1fr\)\)!important/);
  assert.match(mobileCss,/\.profile-mini-grid\.ai,\.profile-mini-grid\.podcast/);
  assert.match(mobileCss,/\.gs-profile-grid/);
  assert.match(mobileCss,/\.kpis>\.kpi:last-child\{grid-column:1\/-1\}/);
});

test("mobile primary touch targets are at least 44px",()=>{
  assert.match(mobileCss,/\.tree-toggle,\.gs-tree-toggle\{[\s\S]*?width:44px!important/);
  assert.match(mobileCss,/\.advice-btn\{width:44px!important;height:44px!important/);
  assert.match(mobileCss,/\.pager-controls button\{min-height:44px\}/);
  assert.match(mobileCss,/\.lang-switch \.lang-btn\{min-height:44px;height:44px;min-width:44px\}/);\n  assert.match(mobileCss,/\.profile-count-filter \.pcf-done\{min-height:44px;height:44px\}/);\n  assert.match(mobileCss,/\.gs-mode\{min-height:44px;height:auto\}/);\n  assert.match(mobileCss,/\.filters \.field select,\.filters \.field input\{[^}]*height:44px/);
});

test("Login remains isolated and receives a compact small-phone layout",()=>{
  const login=read("login.html");
  assert.match(login,/@media\(max-width:360px\)/);
  assert.match(login,/overflow-x:clip/);
  assert.match(login,/mascot-wrap/);
  assert.match(login,/googleSignIn/);
  assert.match(login,/auth\.js\?v=20261210-single-init-v2/);
});

test("published sources, reference date, score helper and authentication imports remain unchanged",()=>{
  const index=read("index.html"),ai=read("ai-tutor.html"),podcast=read("podcast.html");
  assert.ok(index.includes("gid=131857057"));
  assert.ok(ai.includes("gid=223035731"));
  assert.ok(podcast.includes("gid=149082930"));
  assert.match(index,/01\/12\/2569/);
  assert.match(ai,/01\/12\/2569/);
  assert.match(podcast,/01\/12\/2569/);
  assert.match(ai,/ooe-course-score\.js\?v=20261130-dga241-shared-v1/);
  assert.match(podcast,/ooe-course-score\.js\?v=20261130-dga241-shared-v1/);
  for(const page of [...pages,"login.html"])assert.match(read(page),/auth\.js\?v=20261210-single-init-v2/);
});

test("all inline page scripts and the new helper remain syntactically valid",()=>{
  for(const page of [...pages,"login.html"]){
    const html=read(page);
    for(const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)){
      if(match[1].trim())assert.doesNotThrow(()=>new Function(match[1]),page+" inline script");
    }
  }
  assert.doesNotThrow(()=>new Function(mobileJs));
});
