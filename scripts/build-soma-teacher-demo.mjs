/**
 * Build a self-contained rehearsal from the exact production's pure domain modules.
 * No Supabase/Gemini/session/analytics client, no env vars, no network or dependencies
 * required. Requires Node >=22.13 (stripTypeScriptTypes). Output is disposable.
 */
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const out=resolve(root,'dist-soma-teacher-demo');
rmSync(out,{recursive:true,force:true});
mkdirSync(resolve(out,'generated'),{recursive:true});
for(const name of ['index.html','app.js','styles.css','vercel.json']){
 copyFileSync(resolve(root,'demo/soma-teacher',name),resolve(out,name));
}
const pure={
 'readiness.js':'src/features/teacher/somaTeacherReadiness.ts',
 'curriculum.js':'src/features/teacher/somaTeacherDevelopmentCurriculum.ts',
 'development.js':'src/features/teacher/somaTeacherDevelopment.ts',
 'pilot.js':'supabase/functions/_shared/somaTeacherPilot.ts'
};
for(const [name,path] of Object.entries(pure)){
 const source=readFileSync(resolve(root,path),'utf8');
 const js=stripTypeScriptTypes(source,{mode:'strip'})
   .replace("from './somaTeacherDevelopmentCurriculum'","from './curriculum.js'");
 // Explicitly restrict imports to the single known pure curriculum module.
 const imports=[...js.matchAll(/^\s*import\s+.+?\s+from\s+['"]([^'"]+)['"]/gm)].map(m=>m[1]);
 if(imports.some(specifier=>specifier!=='./curriculum.js'))throw new Error('Unexpected dependency in '+path);
 writeFileSync(resolve(out,'generated',name),js);
}
const raw=JSON.parse(readFileSync(resolve(root,'src/data/grade10CurriculumDraft.json'),'utf8'));
const pathways=raw.pathways.map(({id,name})=>({id,name}));
const subjects=raw.subjects.filter(s=>s.grade===10).map(s=>({
 id:s.id,name:s.name,pathways:s.pathways,gradeMatched:s.official_source.document_grade_matched===true,
 // Rehearsal never claims that an official design has been independently verified.
 fullVerified:false,
}));
if(!subjects.some(s=>s.id==='ke-cbe-g10-biology'&&s.pathways.includes('stem')))throw new Error('Biology teaching scenario not found');
writeFileSync(resolve(out,'generated/catalogue.js'),'export const SUBJECTS='+JSON.stringify(subjects)+';\nexport const PATHWAYS='+JSON.stringify(pathways)+';\n');
console.log('Isolated static demonstration generated: dist-soma-teacher-demo');
