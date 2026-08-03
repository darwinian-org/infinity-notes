// ABOUTME: Generates a self-contained mapping/concepts/threads workflow .js for a book
// ABOUTME: Usage: node make-workflow.mjs <bookDir> <mapping|concepts|threads> <outPath>
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const BOOK = process.argv[2], kind = process.argv[3], OUT = process.argv[4];
if (!BOOK || !kind || !OUT) { console.error("usage: make-workflow.mjs <bookDir> <mapping|concepts|threads> <outPath>"); process.exit(2); }
const BUILD = path.join(BOOK, "book-build");
const meta = JSON.parse(readFileSync(path.join(BOOK, "meta.json"), "utf8"));
const cfg = { meta };
const TITLE = meta.title, AUTHOR = (meta.authors || []).join(", ");
const SRC = path.join(BOOK, "notes", "source");
const J = (x) => JSON.stringify(x);

let script;
if (kind === "mapping") {
  const manifest = JSON.parse(readFileSync(path.join(BUILD, "source-manifest.json"), "utf8"));
  const CH = manifest.files.map((f) => ({ i: f.chapter_index, label: f.title, f: f.path }));
  const groups = [];
  for (let k = 0; k < CH.length; k += 2) groups.push(CH.slice(k, k + 2));
  script = `export const meta = { name: 'map-${cfg.meta.id}', description: 'Map ${TITLE}: chapter synopses, concept inventory, thread skeleton', phases: [{title:'Map'},{title:'Synthesize'}] }
const BUILD = ${J(BUILD)}; const SRC = ${J(SRC)};
const groups = ${J(groups)};
const RS = {type:'object',additionalProperties:false,properties:{chapters:{type:'array',items:{type:'object',additionalProperties:false,properties:{index:{type:'number'},label:{type:'string'},synopsis:{type:'string'}},required:['index','label','synopsis']}},concepts:{type:'array',items:{type:'object',additionalProperties:false,properties:{name:{type:'string'},description:{type:'string'},chapters:{type:'array',items:{type:'number'}}},required:['name','description','chapters']}},threads:{type:'array',items:{type:'object',additionalProperties:false,properties:{claim:{type:'string'},chapters:{type:'array',items:{type:'number'}}},required:['claim','chapters']}}},required:['chapters','concepts','threads']};
phase('Map');
const mapped = await parallel(groups.map((g)=>()=>{
  const list=g.map(c=>'- index '+c.i+' "'+c.label+'": '+SRC+'/'+c.f).join('\\n');
  const idxs=g.map(c=>c.i).join(' and ');
  return agent('You are mapping '+${J(AUTHOR)}+"'s book "+${J(TITLE)}+' into an infinity-notes knowledge graph.\\n\\nRead these source files IN FULL with the Read tool:\\n'+list+'\\n\\nReturn JSON:\\n- chapters[]: for each chapter (index '+idxs+') a 3-5 sentence synopsis capturing key ideas/arguments AND events.\\n- concepts[]: candidate CONCEPT notes — reusable ideas, mechanisms, key people, organizations (not one-off examples). name, one-line description, chapter indices.\\n- threads[]: candidate ARGUMENT threads — claims/throughlines the author advances, phrased as claims. claim, chapter indices.\\nBe thorough but precise; favor recurring, load-bearing ideas.',{label:'map:'+g.map(c=>c.i).join('-'),phase:'Map',schema:RS,agentType:'general-purpose'});
}));
const readers = mapped.filter(Boolean);
log('Map complete: '+readers.length+'/'+groups.length);
phase('Synthesize');
const AS = {type:'object',additionalProperties:false,properties:{root_thread:{type:'string'},concept_inventory:{type:'array',items:{type:'object',additionalProperties:false,properties:{name:{type:'string'},description:{type:'string'},chapters:{type:'array',items:{type:'number'}},notes:{type:'string'}},required:['name','description','chapters','notes']}},thread_skeleton:{type:'array',items:{type:'object',additionalProperties:false,properties:{name:{type:'string'},claim:{type:'string'},parent:{type:['string','null']},chapters:{type:'array',items:{type:'number'}}},required:['name','claim','parent','chapters']}},wrote_files:{type:'boolean'}},required:['root_thread','concept_inventory','thread_skeleton','wrote_files']};
const agg = await agent('You are the lead editor building planning artifacts for an infinity-notes edition of '+${J(AUTHOR)}+"'s "+${J(TITLE)}+'.\\n\\nBelow is JSON from '+readers.length+' mapping agents (chapter synopses + candidate concepts + candidate thread claims):\\n\\n\`\`\`json\\n'+JSON.stringify(readers)+'\\n\`\`\`\\n\\nProduce THREE artifacts and WRITE each to disk with the Write tool, then return structured data.\\n1) '+BUILD+'/chapter-map.md — one "## <index>. <label>" section per chapter with a clear synopsis.\\n2) '+BUILD+'/concept-inventory.md — a deduped markdown table | Name | Description | Chapters | Notes |. Merge near-duplicates into one canonical name; drop one-off examples. Aim for 30-60 canonical concepts (technical ideas/mechanisms, people, organizations).\\n3) '+BUILD+'/thread-skeleton.md — a hierarchical indented list reflecting the ARGUMENT structure (not chapter order): ONE root thread (central thesis), 4-8 top-level throughlines, children that SUPPORT/ELABORATE parents (2-4 levels). Chapter indices in brackets.\\nThen return: root_thread (exact root name), concept_inventory[], thread_skeleton[] (parent null for root), wrote_files:true.\\nRules: a CONCEPT is definable (what something is); a THREAD is a CLAIM. Parent-child = supports/elaborates. Every thread NAME must be a full Title-Case claim or crisp title (e.g. "Focus and Commit to the Vital Few"), NEVER a slug, lowercase, or single word, and NEVER equal even case-insensitively to any concept name.',{label:'synthesize',phase:'Synthesize',schema:AS,agentType:'general-purpose',effort:'high'});
log('Synthesize complete: root="'+(agg&&agg.root_thread)+'"');
return {root_thread:agg&&agg.root_thread,concepts:agg&&agg.concept_inventory&&agg.concept_inventory.length,threads:agg&&agg.thread_skeleton&&agg.thread_skeleton.length,wrote_files:agg&&agg.wrote_files};
`;
} else if (kind === "concepts") {
  const inv = JSON.parse(readFileSync(path.join(BUILD, "inventory.clean.json"), "utf8"));
  const primary = (x) => Math.min(...x.chapters);
  const sorted = [...inv.concepts].sort((a, b) => primary(a) - primary(b) || a.name.localeCompare(b.name));
  const per = Math.max(4, Math.ceil(sorted.length / 12));
  const groups = [];
  for (let i = 0; i < sorted.length; i += per) groups.push(sorted.slice(i, i + per).map((c) => c.name));
  script = `export const meta = { name: 'concepts-${cfg.meta.id}', description: 'Synthesize ${TITLE} concept notes', phases: [{title:'Concepts'}] }
const BUILD = ${J(BUILD)}; const SRC = ${J(SRC)};
const groups = ${J(groups)};
const CS = {type:'object',additionalProperties:false,properties:{concepts:{type:'array',items:{type:'object',additionalProperties:false,properties:{name:{type:'string'},snippet:{type:'string'},synthesis:{type:'string'},key_examples:{type:'array',items:{type:'object',additionalProperties:false,properties:{label:{type:'string'},setup:{type:'string'},quote:{type:'string'},file:{type:'string'},chapter_index:{type:'number'},section:{type:'string'}},required:['label','setup','quote','file','chapter_index','section']}},why_it_matters:{type:'string'},source_chapters:{type:'array',items:{type:'number'}}},required:['name','snippet','synthesis','key_examples','why_it_matters','source_chapters']}}},required:['concepts']};
phase('Concepts');
const results = await parallel(groups.map((g,gi)=>()=>agent(
 'You are authoring nexus-quality CONCEPT notes for an infinity-notes edition of '+${J(AUTHOR)}+"'s "+${J(TITLE)}+'.\\n\\nFIRST read with the Read tool:\\n- '+BUILD+'/inventory.clean.json (all concept names + descriptions + chapters, and all thread names — use EXACT names for [[links]]).\\n- '+BUILD+'/book-config.json ("sourceFiles": chapter_index->filename; "labels").\\n\\nAUTHOR ONLY these concepts (exact names):\\n'+g.map(n=>'  - '+n).join('\\n')+'\\n\\nFor each: read the most relevant source file(s) from '+SRC+'/<filename> and extract real quotes. Produce snippet; synthesis (3-5 sentences, >=2 inline [[links]]); key_examples (1-3: label, setup, quote, file, chapter_index, section); why_it_matters (paragraph, >=2 [[links]]); source_chapters.\\n\\nQUOTE RULES (quotes are machine-verified as exact substrings): copy each quote CHARACTER-FOR-CHARACTER from the source .md (preserve punctuation/curly quotes); a quote is one CONTIGUOUS passage, ideally a full sentence >10 words; never paraphrase or invent; file=exact filename; section=short phrase, NO COLON.\\nLINK RULES: [[Name]] must be EXACTLY a concept or thread name from inventory.clean.json.\\n\\nReturn { "concepts": [...] } with exactly your '+g.length+' assigned concepts.',
 {label:'concepts:'+gi,phase:'Concepts',schema:CS,agentType:'general-purpose'})));
const authored = results.filter(Boolean).flatMap(r=>r.concepts||[]);
log('Concepts complete: '+authored.length);
return {authored:authored.length,groups:groups.length};
`;
} else if (kind === "threads") {
  const inv = JSON.parse(readFileSync(path.join(BUILD, "inventory.clean.json"), "utf8"));
  const primary = (x) => Math.min(...x.chapters);
  const sorted = [...inv.threads].sort((a, b) => primary(a) - primary(b) || a.name.localeCompare(b.name));
  const per = Math.max(4, Math.ceil(sorted.length / 11));
  const groups = [];
  for (let i = 0; i < sorted.length; i += per) groups.push(sorted.slice(i, i + per).map((t) => t.name));
  script = `export const meta = { name: 'threads-${cfg.meta.id}', description: 'Synthesize ${TITLE} thread notes', phases: [{title:'Threads'}] }
const BUILD = ${J(BUILD)}; const SRC = ${J(SRC)};
const groups = ${J(groups)};
const TS = {type:'object',additionalProperties:false,properties:{threads:{type:'array',items:{type:'object',additionalProperties:false,properties:{name:{type:'string'},snippet:{type:'string'},claim:{type:'string'},parent:{type:['string','null']},points:{type:'array',items:{type:'object',additionalProperties:false,properties:{label:{type:'string'},concept_links:{type:'array',items:{type:'string'}},text:{type:'string'},quote:{type:'string'},file:{type:'string'},chapter_index:{type:'number'},section:{type:'string'}},required:['label','concept_links','text','quote','file','chapter_index','section']}},source_chapters:{type:'array',items:{type:'number'}}},required:['name','snippet','claim','parent','points','source_chapters']}}},required:['threads']};
phase('Threads');
const results = await parallel(groups.map((g,gi)=>()=>agent(
 'You are authoring nexus-quality THREAD notes (a claim plus argument steps grounded in verbatim quotes) for an infinity-notes edition of '+${J(AUTHOR)}+"'s "+${J(TITLE)}+'.\\n\\nFIRST read with the Read tool:\\n- '+BUILD+'/inventory.clean.json (each thread name, claim, parent, chapters; and all concept names for [[links]]).\\n- '+BUILD+'/book-config.json ("sourceFiles"; "labels").\\n\\nAUTHOR ONLY these threads (exact names):\\n'+g.map(n=>'  - '+n).join('\\n')+'\\n\\nFor each: use its parent/claim/chapters from inventory.clean.json, READ the relevant source file(s) from '+SRC+'/<filename>. Produce snippet; claim (2-3 sentences); parent (exact parent name, null only for the single root); points (3-6 steps: label (short bold heading <=10 words), concept_links, text (2-4 sentences embedding those [[links]]), quote+file+chapter_index+section); source_chapters.\\n\\nQUOTE RULES (machine-verified exact substrings): copy CHARACTER-FOR-CHARACTER from the source .md; one CONTIGUOUS passage, ideally a full sentence >10 words; never paraphrase/invent; if a step truly has no quote set quote to ""; file=exact filename; section=short phrase NO COLON.\\nLINK RULES: [[Name]] must be EXACTLY a concept/thread name from inventory.clean.json; every point text has >=1 inline [[link]].\\n\\nReturn { "threads": [...] } with exactly your '+g.length+' assigned threads.',
 {label:'threads:'+gi,phase:'Threads',schema:TS,agentType:'general-purpose'})));
const authored = results.filter(Boolean).flatMap(r=>r.threads||[]);
log('Threads complete: '+authored.length);
return {authored:authored.length,groups:groups.length};
`;
} else { console.error("unknown kind"); process.exit(2); }

writeFileSync(OUT, script);
console.log(`wrote ${kind} workflow -> ${OUT}`);
