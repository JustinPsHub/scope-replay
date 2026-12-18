import {demo,reconcile,parseMoney,formatMoney,exportCsv,validateRows,MAX_ROWS} from './engine.mjs';
import {createWorkspaceStorage} from './workspace-storage.mjs';

const $=id=>document.getElementById(id);
const key='scope-replay:workspace:v1';
const storage=createWorkspaceStorage(()=>window.localStorage,key,navigator.locks);
const sample=()=>({name:'Porch renovation',sample:true,rows:validateRows(demo)});
const refs=[['Original quote','quoteRef'],['Approved change','approvedRef'],['Final invoice','invoiceRef']];
let saving=false;
let workspace=sample(),filter='all',query='',editId=null,action='',staged=null,toastTimer,persistence=true,expanded=new Set(),result=null;
function make(tag,text,classes){
 const el=document.createElement(tag);
 if(text!==undefined)el.textContent=text;
 if(classes)el.className=classes;
 return el;
}
function projectName(value){
 if(typeof value!=='string'||!value.trim()||value.length>100||/[\u0000-\u001F\u007F]/u.test(value))throw new TypeError('Enter a project name between 1 and 100 characters.');
 return value.trim();
}
function decode(value){
 if(!value||value.type!=='scope-replay'||value.version!==1||value.currency!=='USD'||typeof value.sample!=='boolean')throw new TypeError('Choose a Scope Replay v1 JSON backup.');
 const name=projectName(value.name);const rows=validateRows(value.rows);
 if(rows.some(row=>row.label.length>120))throw new RangeError('Line descriptions must be at most 120 characters.');
 return {name,sample:value.sample,rows};
}
const pack=(value=workspace)=>({type:'scope-replay',version:1,currency:'USD',...value});
function alert(message=''){
 const e=$('workspace-error');e.hidden=!message;e.textContent=message;
}
const raw=storage.load();
persistence=storage.available;
if(raw){
 try{workspace=decode(JSON.parse(raw));}catch{alert('The saved workspace couldn’t be read. A clean demo is open instead.');}
}
const updatedMessage='A newer version was saved in another tab. This change was not saved. Copy any unsaved text, then reload this page before trying again.';
addEventListener('storage',e=>{
 if((e.key===key&&storage.wasChanged(e.newValue))||(e.key===null&&storage.wasChanged(null))){
  alert('Another tab changed the saved project. Reload to review the latest version before editing here.');
 }
});
async function persist(next){
 const result=await storage.save(JSON.stringify(pack(next)));
 if(result!=='conflict'){
  workspace=next;
  persistence=result==='saved';
 }
 return result;
}
function announce(message){
 const e=$('status');clearTimeout(toastTimer);e.hidden=false;e.textContent=message;
 toastTimer=setTimeout(()=>{e.hidden=true;},5000);
}
function amt(n){return formatMoney(n);}
function signed(n){return n>0?'+'+amt(n):amt(n);}
function decimal(n){return (n<0?'-':'')+Math.floor(Math.abs(n)/100)+'.'+String(Math.abs(n)%100).padStart(2,'0');}
function numbers(t){
 const verdict=!workspace.rows.length?'Add a line to start comparing':t.mismatchCount===0?'All lines match their expected amounts':t.mismatchCount+' '+(t.mismatchCount===1?'line':'lines')+' to review';
 const parts=[['Original quote',amt(t.quote),'Before approved changes'],['Expected total',amt(t.expected),signed(t.approved)+' in approved changes'],['Final invoice',amt(t.invoice),signed(t.delta)+' vs. the original quote'],['Net difference',signed(t.unapproved),verdict]];
 const tray=$('numbers');tray.replaceChildren();
 for(const [i,[title,value,note]] of parts.entries()){
  const box=make('div',undefined,'number'+(i===3&&t.mismatchCount?' emphasis':''));
  box.append(make('span',title),make('strong',value),make('small',note));tray.append(box);
 }
}
function rowElement(row){
 const d=make('details',undefined,'line');d.dataset.status=row.status;d.dataset.id=row.id;d.open=expanded.has(row.id);
 d.addEventListener('toggle',()=>{if(!d.isConnected)return;if(d.open)expanded.add(row.id);else expanded.delete(row.id);});
 const s=make('summary');const name=make('span',row.label,'line-name');
 name.append(make('span',row.status==='over'?'Over expected':row.status==='under'?'Under expected':'Matched','line-state'));s.append(name);
 for(const [caption,value] of [['Quote',amt(row.quote)],['Expected',amt(row.expected)],['Invoiced',amt(row.invoice)],['Difference',signed(row.unapproved)]]){
  const cell=make('span',undefined,'cell'+(caption==='Difference'?' difference':''));
  cell.append(make('small',caption),document.createTextNode(value));s.append(cell);
 }
 const caret=make('span',undefined,'chev');caret.setAttribute('aria-hidden','true');s.append(caret);d.append(s);
 const section=make('div',undefined,'evidence');
 for(const [caption,k] of refs){
  const block=make('div',undefined,'e-card');block.append(make('strong',caption),make('p',row[k]||'No reference added'));section.append(block);
 }
 const buttons=make('div',undefined,'e-actions');
 buttons.append(make('p',amt(row.quote)+' quote '+(row.approved<0?'−':'+')+' '+amt(Math.abs(row.approved))+' approved = '+amt(row.expected)+' expected.'));
 const edit=make('button','Edit line','button soft');edit.type='button';edit.setAttribute('aria-label','Edit '+row.label);edit.onclick=()=>openLine(row);
 const del=make('button','Remove','button soft');del.type='button';del.setAttribute('aria-label','Remove '+row.label);del.onclick=()=>openProject('remove',row);
 buttons.append(edit,del);section.append(buttons);d.append(section);return d;
}
function candidateRows(){
 return result.rows.filter(x=>(filter==='all'||(filter==='match'?x.status==='match':x.status!=='match'))&&(!query||[x.label,x.quoteRef,x.approvedRef,x.invoiceRef].some(z=>z.toLowerCase().includes(query))));
}
function renderLines(){
 const {rows,totals}=result;
 const shown=candidateRows();
 const container=$('lines');container.replaceChildren(...shown.map(rowElement));
 if(!shown.length)container.append(make('div',rows.length?'No lines match. Try a different filter or search.':'No lines yet. Add your first quoted or invoiced item.','empty'));
 $('filter-result').textContent=shown.length+' of '+rows.length+' lines shown.';
 $('review-subtitle').textContent=totals.mismatchCount?amt(totals.extra)+' over expected and '+amt(totals.short)+' under expected across individual lines.':'Compare the same scope across all three documents.';
 for(const b of document.querySelectorAll('[data-filter]')){
  const which=b.dataset.filter;b.setAttribute('aria-pressed',String(filter===which));
  if(which==='review')b.textContent='Needs review ('+totals.mismatchCount+')';
 }
 $('export').disabled=!rows.length;$('add-line').disabled=rows.length>=MAX_ROWS;
}
function render({focusRow=null}={}){
 result=reconcile(workspace.rows);
 $('job-title').textContent=workspace.name;
 $('job-caption').textContent=workspace.sample?'Sample mode · fictional amounts. Open a line to see its document references.':'Your project · compare the quote, changes, and invoice in USD.';
 $('local-state').textContent=persistence?'Changes save in this browser. Download a backup before clearing site data.':'This browser blocked local saving. Download a backup before leaving.';
 $('open-workbench').firstChild.nodeValue=workspace.sample?'Open porch demo ':'Open current job ';
 numbers(result.totals);renderLines();
 if(focusRow){
  const item=[...$('lines').children].find(el=>el.dataset.id===focusRow);
  (item?.querySelector('summary')??$('add-line')).focus({preventScroll:true});
 }
}
function field(form,k){return form.elements.namedItem(k);}
function openLine(row=null){
 const f=$('line-form');f.reset();editId=row?.id??null;
 $('line-heading').textContent=row?'Edit line':'Add line';
 f.querySelector('.source-editor').open=!!row&&refs.some(([,k])=>row[k]);
 $('line-error').hidden=true;
 for(const el of f.elements)el.removeAttribute('aria-invalid');
 if(row){
  field(f,'label').value=row.label;
  for(const k of ['quote','approved','invoice'])field(f,k).value=decimal(row[k]);
  for(const [,k] of refs)field(f,k).value=row[k];
 }
 $('line-dialog').showModal();field(f,'label').focus();
}
function missingOrInvalid(k,message){
 const el=field($('line-form'),k);
 if(el){el.setAttribute('aria-invalid','true');el.focus();}
 $('line-error').textContent=message;$('line-error').hidden=false;
}
$('line-form').addEventListener('input',e=>{e.target.removeAttribute('aria-invalid');$('line-error').hidden=true;});
$('line-form').addEventListener('submit',async e=>{
 e.preventDefault();if(saving)return;const f=e.currentTarget;
 const label=field(f,'label').value.trim();
 if(!label||label.length>120)return missingOrInvalid('label','Enter a line description, up to 120 characters.');
 const entered={id:editId??globalThis.crypto?.randomUUID?.()??('line-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)),label};
 for(const [k,txt] of [['quote','Original quote'],['approved','Approved change'],['invoice','Final invoice']]){
  try{entered[k]=parseMoney(field(f,k).value);}
  catch(err){return missingOrInvalid(k,txt+': '+err.message);}
 }
 if(entered.quote<0)return missingOrInvalid('quote','The original quote cannot be negative. Put credits in the change or invoice field.');
 if(entered.quote+entered.approved<0)return missingOrInvalid('approved','The approved change cannot reduce the expected amount below zero.');
 for(const [,k] of refs)entered[k]=field(f,k).value;
 let next;
 try{next={...workspace,rows:validateRows(editId?workspace.rows.map(x=>x.id===editId?entered:x):[...workspace.rows,entered])};}
 catch(err){return missingOrInvalid(null,err.message);}
 saving=true;
 const saved=await persist(next);
 saving=false;
 if(saved==='conflict')return missingOrInvalid(null,updatedMessage);
 expanded.add(entered.id);filter='all';query='';$('search').value='';
 $('line-dialog').close();render({focusRow:entered.id});announce(editId?'Line updated.':'Line added.');
});
function openProject(next,data=null){
 action=next;staged=data;$('project-error').hidden=true;const d=$('project-dialog'), f=$('project-form');f.reset();
 const named=next==='new'||next==='rename';
 const labels={new:'Start a job',rename:'Rename project',demo:'Reload the sample?',import:'Restore this backup?',remove:'Remove this line?'};
 const prompts={new:'Start with an empty workbench. This replaces the open project. Back it up first if you want to keep it.',rename:'Pick a name that will be easy to recognize in your backups.',demo:'This replaces the open project with the fictional porch sample. Back it up first to keep your work.',import:'Restore “'+(data?.name??'')+'” and replace the open project. Back up the current job first if you need both.',remove:'Remove “'+(data?.label??'')+'” from this job? The totals will be recalculated.'};
 $('project-heading').textContent=labels[next];$('project-message').textContent=prompts[next];
 $('name-wrap').hidden=!named;const input=field(f,'title');input.disabled=!named;input.required=named;if(named)input.value=next==='rename'?workspace.name:'';
 $('project-next').textContent={new:'Start job',rename:'Save name',demo:'Reload sample',import:'Restore backup',remove:'Remove line'}[next];
 d.showModal();(named?input: f.querySelector('.dialog-actions [data-close]')).focus();
}
$('project-form').addEventListener('submit',async e=>{
 e.preventDefault();if(saving)return;const f=e.currentTarget;const next=action;let candidate;
 if(next==='new'||next==='rename'){
  const name=field(f,'title');let n;
  try{n=projectName(name.value);}catch(err){name.setCustomValidity(err.message);name.reportValidity();return;}
  if(next==='rename')candidate={...workspace,name:n};
  else candidate={name:n,sample:false,rows:[]};
 }else if(next==='demo')candidate=sample();
 else if(next==='import')candidate=staged;
 else if(next==='remove')candidate={...workspace,rows:workspace.rows.filter(row=>row.id!==staged.id)};
 else return;
 saving=true;
 const saved=await persist(candidate);
 saving=false;
 if(saved==='conflict'){
  const err=$('project-error');err.textContent=updatedMessage;err.hidden=false;return;
 }
 if(next==='remove')expanded.delete(staged.id);
 if(['new','demo','import'].includes(next)){filter='all';query='';$('search').value='';expanded.clear();}
 $('project-dialog').close();alert();render();
 if(next==='new'){location.hash='workbench';$('workbench').focus({preventScroll:true});}
 if(next==='remove')$('add-line').focus({preventScroll:true});
 announce({new:'New project started.',rename:'Project renamed.',demo:'Sample restored.',import:'Backup restored.',remove:'Line removed.'}[next]);
});
field($('project-form'),'title').addEventListener('input',e=>e.target.setCustomValidity(''));
$('project-dialog').addEventListener('close',()=>field($('project-form'),'title').setCustomValidity(''));
for(const button of document.querySelectorAll('[data-close]'))button.onclick=()=>button.closest('dialog').close();
$('new-job').onclick=()=>openProject('new');
$('rename').onclick=()=>openProject('rename');
$('reset-demo').onclick=()=>openProject('demo');
$('add-line').onclick=()=>openLine();
for(const b of document.querySelectorAll('[data-filter]'))b.onclick=()=>{filter=b.dataset.filter;renderLines();};
$('search').oninput=e=>{query=e.target.value.trim().toLowerCase();renderLines();};
const slug=()=>workspace.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,56)||'scope-replay';
function download(content,type,suffix){
 const url=URL.createObjectURL(new Blob([content],{type}));
 const a=make('a');a.href=url;a.download=slug()+suffix;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
$('export').onclick=()=>{download(exportCsv(workspace.rows),'text/csv;charset=utf-8','-review.csv');announce('CSV downloaded.');};
$('backup').onclick=()=>{download(JSON.stringify(pack(),null,2)+'\n','application/json','-scope-replay.json');announce('Project backup downloaded.');};
$('restore').onclick=()=>{$('backup-file').value='';$('backup-file').click();};
$('backup-file').addEventListener('change',async e=>{
 const file=e.target.files?.[0];if(!file)return;
 try{
  if(file.size>2_000_000)throw new RangeError('Choose a Scope Replay backup under 2 MB.');
  const data=decode(JSON.parse(await file.text()));alert();openProject('import',data);
 }catch(err){alert('Backup not opened. '+(err instanceof SyntaxError?'The file is not valid JSON.':err.message));}
});
const sampleTotals=reconcile(demo).totals;
for(const el of document.querySelectorAll('[data-demo-total]')){
 const k=el.dataset.demoTotal;el.textContent=['approved','unapproved'].includes(k)?signed(sampleTotals[k]):amt(sampleTotals[k]);
}
render();
