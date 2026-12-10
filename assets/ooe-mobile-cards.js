/* Mobile-only presentation helpers for OOE Dashboard tables and filters.
   Does not read or change source data, scores, KPI values, filters or pagination. */
(function(root){
  'use strict';
  const doc=root.document;
  if(!doc)return;

  function isEnglish(){
    return String(doc.documentElement.lang||'th').toLowerCase().startsWith('en');
  }

  function enhanceFilterPanel(panel,index){
    if(panel.dataset.ooeMobileUxReady==='true')return;
    const body=doc.createElement('div');
    body.className='ooe-mobile-filter-body';
    body.id='ooeMobileFilterBody'+String(index+1);
    Array.from(panel.childNodes).forEach(node=>body.appendChild(node));

    const toggle=doc.createElement('button');
    toggle.type='button';
    toggle.className='ooe-mobile-filter-toggle';
    toggle.setAttribute('aria-controls',body.id);
    toggle.setAttribute('aria-expanded','true');

    const label=doc.createElement('span');
    label.className='ooe-mobile-filter-label';
    label.textContent=isEnglish()?'Filters':'ตัวกรอง';

    const summary=doc.createElement('span');
    summary.className='ooe-mobile-filter-summary';
    summary.hidden=true;

    const chevron=doc.createElement('span');
    chevron.className='ooe-mobile-filter-chevron';
    chevron.setAttribute('aria-hidden','true');
    chevron.textContent='⌄';

    toggle.append(label,summary,chevron);
    panel.append(toggle,body);
    panel.dataset.ooeMobileUxReady='true';

    const searchField=body.querySelector('input[type="search"]');
    if(searchField&&searchField.closest('.field'))searchField.closest('.field').classList.add('ooe-mobile-full');
    const actions=body.querySelector('.filter-actions');
    if(actions)actions.classList.add('ooe-mobile-full');

    const mobile=typeof root.matchMedia==='function'&&root.matchMedia('(max-width: 650px)').matches;
    if(mobile){
      panel.classList.add('is-collapsed');
      toggle.setAttribute('aria-expanded','false');
    }

    function updateCount(){
      const active=new Set();
      body.querySelectorAll('.field').forEach(field=>{
        const select=field.querySelector('select');
        const search=field.querySelector('input[type="search"]');
        if(select&&String(select.value||'').trim())active.add(field);
        if(search&&String(search.value||'').trim())active.add(field);
        if(field.querySelector('.profile-count-filter input[type="checkbox"]:checked'))active.add(field);
      });
      summary.textContent=active.size?String(active.size):'';
      summary.hidden=active.size===0;
    }

    toggle.addEventListener('click',function(){
      const expanded=toggle.getAttribute('aria-expanded')!=='true';
      toggle.setAttribute('aria-expanded',String(expanded));
      panel.classList.toggle('is-collapsed',!expanded);
    });
    body.addEventListener('input',updateCount);
    body.addEventListener('change',updateCount);
    updateCount();
  }

  function setTableLabels(table){
    const headers=Array.from(table.querySelectorAll('thead th')).map(cell=>
      String(cell.textContent||'').replace(/\s+/g,' ').trim()
    );
    const isTreeTable=table.classList.contains('gs-tree-table');
    const courseLabel=isEnglish()?'Course':'รายวิชา';

    table.querySelectorAll('tbody tr').forEach(row=>{
      const cells=Array.from(row.children).filter(cell=>cell.tagName==='TD');
      if(!cells.length)return;

      if(row.classList.contains('faculty-group-row')||row.classList.contains('gs-faculty-group-row')){
        row.classList.add('ooe-mobile-group-row');
        return;
      }
      if(row.classList.contains('skeleton-table-row')){
        row.classList.add('ooe-mobile-card-row');
      }else if(cells.length===1&&Number(cells[0].getAttribute('colspan')||1)>1){
        row.classList.add('ooe-mobile-empty-row');
        return;
      }else{
        row.classList.add('ooe-mobile-card-row');
      }

      const isCourseGroup=row.classList.contains('course-group-row')||row.classList.contains('gs-course-row');
      const isProfileChild=row.classList.contains('profile-row')||row.classList.contains('gs-profile-row');
      const isFlatProfile=row.classList.contains('profile-flat-row');
      const isPlainProfile=!isTreeTable&&!isCourseGroup&&!isProfileChild&&
        !row.classList.contains('faculty-group-row')&&!row.classList.contains('gs-faculty-group-row')&&
        !row.classList.contains('skeleton-table-row');
      if(isFlatProfile||isPlainProfile)row.classList.add('ooe-mobile-profile-view-row');

      cells.forEach((cell,index)=>{
        const colspan=Number(cell.getAttribute('colspan')||1);
        if(colspan>1){
          if(cell.dataset.mobileLabel!=='')cell.dataset.mobileLabel='';
          return;
        }
        const label=isCourseGroup&&index===0?courseLabel:(headers[index]||'');
        if(cell.dataset.mobileLabel!==label)cell.dataset.mobileLabel=label;
        const hasControl=!!cell.querySelector('button,a,input,select,svg,img');
        const empty=!String(cell.textContent||'').trim()&&!hasControl;
        cell.classList.toggle('ooe-mobile-empty-cell',empty);
        const placeholder=isCourseGroup&&String(cell.textContent||'').trim()==='—';
        cell.classList.toggle('ooe-mobile-placeholder-cell',placeholder);
      });
    });
  }

  function enhanceTable(table){
    if(table.dataset.ooeMobileUxReady==='true')return;
    table.dataset.ooeMobileUxReady='true';
    setTableLabels(table);
    if(typeof root.MutationObserver!=='function')return;
    let scheduled=false;
    const observer=new root.MutationObserver(function(){
      if(scheduled)return;
      scheduled=true;
      const refresh=function(){
        scheduled=false;
        setTableLabels(table);
      };
      if(typeof root.requestAnimationFrame==='function')root.requestAnimationFrame(refresh);
      else Promise.resolve().then(refresh);
    });
    observer.observe(table,{subtree:true,childList:true,characterData:true});
  }

  function updateLanguageLabels(){
    doc.querySelectorAll('.ooe-mobile-filter-label').forEach(label=>{
      label.textContent=isEnglish()?'Filters':'ตัวกรอง';
    });
    doc.querySelectorAll('.table-wrap table').forEach(setTableLabels);
  }

  function init(){
    Array.from(doc.querySelectorAll('.filters')).forEach(enhanceFilterPanel);
    Array.from(doc.querySelectorAll('.table-wrap table')).forEach(enhanceTable);
    if(typeof root.MutationObserver==='function'){
      const languageObserver=new root.MutationObserver(updateLanguageLabels);
      languageObserver.observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});
    }
  }

  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})(window);
