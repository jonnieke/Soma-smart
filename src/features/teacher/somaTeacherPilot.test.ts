import {describe,expect,it} from 'vitest';
import {parsePilotSnapshot,summarisePilot,PILOT_MODULE_IDS,PILOT_CHALLENGE_IDS,type PilotSnapshot} from '../../../supabase/functions/_shared/somaTeacherPilot';
import {DEVELOPMENT_MODULES,CHALLENGE_CATEGORIES} from './somaTeacherDevelopmentCurriculum';

const complete: PilotSnapshot = {version:1,baselineCorrect:2,followUpCorrect:5,completedModules:[...PILOT_MODULE_IDS],challenges:['resources']};
const early:PilotSnapshot={version:1,baselineCorrect:3,followUpCorrect:null,completedModules:[],challenges:[]};
describe('Institutional pilot wire contract',()=>{
  it('stays in sync with Phase 3 curriculum version 1',()=>{
    expect([...PILOT_MODULE_IDS]).toEqual(DEVELOPMENT_MODULES.map(m=>m.id));
    expect([...PILOT_CHALLENGE_IDS]).toEqual(CHALLENGE_CATEGORIES.map(c=>c.id));
  });
  it('rejects unknown keys, duplicate categories, impossible scores and out-of-sequence progress',()=>{
    expect(parsePilotSnapshot(complete)).toEqual(complete);
    for(const bad of [{...complete,teacherName:'private'},{...complete,reportId:'raw-device-id'},{...complete,baselineCorrect:7},{...complete,challenges:['resources','resources']},{...complete,challenges:['private comment']},{...complete,completedModules:['orientation']},{...complete,baselineCorrect:null},{...early,baselineCorrect:null}])expect(parsePilotSnapshot(bad)).toBeNull();
    expect(parsePilotSnapshot({...early,baselineCorrect:null,challenges:['resources']})).not.toBeNull();
  });
  it('excludes inactive and malformed rows; paired averages use matched accounts only',()=>{
    const members=[
      ...Array.from({length:5},()=>({status:'active' as const,snapshot:complete})),
      ...Array.from({length:3},()=>({status:'active' as const,snapshot:early})),
      {status:'withdrawn' as const,snapshot:complete},
      {status:'revoked' as const,snapshot:complete},
      {status:'active' as const,snapshot:{...complete,unknown:'ignore'}},
      {status:'invited' as const,snapshot:null},
    ];
    const s=summarisePilot(members);
    expect(s.shared).toBe(8);expect(s.pairedCount).toBe(5);
    expect(s.baselinePercent).toBe(33);expect(s.followUpPercent).toBe(83);
    expect(s.completedAll).toBe(5);expect(s.challenges.find(c=>c.id==='resources')?.count).toBe(5);
    expect(s.challenges.find(c=>c.id==='digital-access')?.count).toBeNull();
    expect(s.withdrawn).toBe(1);expect(s.revoked).toBe(1);
  });
  it('suppresses small paired groups and complementary small category counts',()=>{
    const four=summarisePilot(Array.from({length:4},()=>({status:'active' as const,snapshot:complete})));
    expect(four.baselinePercent).toBeNull();expect(four.modules.every(m=>m.count===null)).toBe(true);
    const seven=summarisePilot([...Array.from({length:6},()=>({status:'active' as const,snapshot:complete})),{status:'active',snapshot:early}]);
    expect(seven.completedAll).toBeNull();expect(seven.challenges.find(c=>c.id==='resources')?.count).toBeNull();
  });
});
