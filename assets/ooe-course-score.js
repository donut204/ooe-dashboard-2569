/* Shared AI Tutor / Podcast course scoring. Input ProfileScore is the published 0–1 value.
   Cohorts of the same courseType share evidence only when they belong to the same learner group.
   Explicit instructor suffixes in courseProfile identify separate learner groups.
   Do not infer group separation from display names or combine evidence across course types.
   OWNER-approved one-course exception: Digital Media DGA241 GN/GR exact TT pair is one shared learner group. */
(function(root){
  'use strict';
  function cohortKey(profile){
    const name=String(profile?.courseProfile??'').trim();
    const match=name.match(/\([A-Z]+\)-\([A-Z]+\)-([a-z][a-z0-9._-]*)$/i);
    return match?'instructor:'+match[1].toLowerCase():'shared';
  }
  // Exact 30/11/2569 OWNER exception: these two published Profiles are one learner group,
  // even though they are marked GN and GR. All other courses retain per-type aggregation.
  function isDga241SharedLearnerGroup(profiles){
    if(profiles.length!==2)return false;
    const required=new Map([
      ['691GN-DGA241(TL)-(TT)','GN'],
      ['691GR-DGA241(TL)-(TT)','GR']
    ]);
    const names=new Set();
    for(const profile of profiles){
      const name=String(profile?.courseProfile??'').trim();
      if(String(profile?.faculty??'').trim()!=='ดิจิทัลมีเดีย'
        ||String(profile?.courseCode??'').trim()!=='DGA241'
        ||String(profile?.courseType??'').trim()!==required.get(name))return false;
      names.add(name);
    }
    return names.size===2;
  }
  function courseScore(profiles){
    if(!Array.isArray(profiles)||profiles.length===0)return 0;
    if(isDga241SharedLearnerGroup(profiles)){
      return Math.max(...profiles.map(profile=>{
        const value=Number(profile.profileScore);
        return Number.isFinite(value)?Math.min(1,Math.max(0,value)):0;
      }));
    }
    const byType=new Map();
    profiles.forEach(profile=>{
      const type=String(profile.courseType??'').trim();
      const cohort=cohortKey(profile);
      if(!byType.has(type))byType.set(type,new Map());
      const cohorts=byType.get(type);
      if(!cohorts.has(cohort))cohorts.set(cohort,[]);
      const value=Number(profile.profileScore);
      cohorts.get(cohort).push(Number.isFinite(value)?Math.min(1,Math.max(0,value)):0);
    });
    const typeScores=[...byType.values()].map(cohorts=>{
      const cohortScores=[...cohorts.values()].map(scores=>Math.max(...scores));
      return cohortScores.reduce((sum,score)=>sum+score,0)/cohortScores.length;
    });
    return typeScores.reduce((sum,score)=>sum+score,0)/typeScores.length;
  }
  const API={courseScore,cohortKey};
  if(root)root.OOECourseScore=API;
  if(typeof module==='object'&&module.exports)module.exports=API;
})(typeof window!=='undefined'?window:typeof globalThis!=='undefined'?globalThis:null);
