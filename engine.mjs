// USD integer cents throughout. Caps also keep aggregated sums safely within Number.MAX_SAFE_INTEGER.
export const MAX_ROWS=1000, MAX_CENTS=100_000_000_000;
const MONEY=/^(-)?\$?((?:\d{1,3}(?:,\d{3})+|\d+))(?:\.(\d{1,2}))?$/u;
export function parseMoney(value){
 if(typeof value!=='string'&&typeof value!=='number')throw new TypeError('Enter a dollar amount, such as 120.50.');
 const input=String(value).trim();
 const m=input.length<=35&&MONEY.exec(input);
 if(!m)throw new TypeError('Use a dollar amount with up to two decimal places.');
 const cents=Number(m[2].replaceAll(',',''))*100+Number((m[3]??'').padEnd(2,'0'));
 if(!Number.isSafeInteger(cents)||cents>MAX_CENTS)throw new RangeError('Amount must not exceed $1,000,000,000.');
 return m[1]&&cents!==0?-cents:cents;
}
function exactDollars(cents){
 if(!Number.isSafeInteger(cents))throw new TypeError('Money must be integer cents.');
 const n=Math.abs(cents);
 return (cents<0?'-':'')+Math.floor(n/100)+'.'+String(n%100).padStart(2,'0');
}
export function formatMoney(cents){
 const [whole,fraction]=exactDollars(cents).replace(/^-/,'').split('.');
 return (cents<0?'-$':'$')+whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+fraction;
}
function stringField(value,field,size,prefix,required=false){
 if(value==null&&!required)return '';
 if(typeof value!=='string'||value.length>size||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(value))throw new TypeError(prefix+field+' must be text of at most '+size+' characters.');
 const text=value.trim();
 if(required&&!text)throw new TypeError(prefix+'Enter '+field+'.');
 return text;
}
function centField(value,field,prefix,signed=false){
 if(!Number.isSafeInteger(value)||Math.abs(value)>MAX_CENTS||(!signed&&value<0))throw new TypeError(prefix+field+' must be '+(signed?'':'nonnegative ')+'whole cents, up to $1,000,000,000.');
 return value===0?0:value;
}
export function validateRows(input){
 if(!Array.isArray(input)||input.length>MAX_ROWS)throw new TypeError('A project must have at most '+MAX_ROWS+' line items.');
 const seen=new Set();
 return Array.from(input,(row,i)=>{
  const prefix='Line '+(i+1)+': ';
  if(!row||typeof row!=='object'||Array.isArray(row))throw new TypeError(prefix+'Invalid line item.');
  const id=stringField(row.id,'an ID',80,prefix,true);
  if(seen.has(id))throw new TypeError(prefix+'Duplicate line ID.');
  seen.add(id);
  const label=stringField(row.label,'a description',120,prefix,true);
  const quote=centField(row.quote,'Original quote',prefix);
  const approved=centField(row.approved,'Approved change',prefix,true);
  const invoice=centField(row.invoice,'Final invoice',prefix,true);
  if(quote+approved<0)throw new RangeError(prefix+'Approved changes cannot reduce the expected line amount below $0.00.');
  return {id,label,quote,approved,invoice,
   quoteRef:stringField(row.quoteRef,'Quote reference',240,prefix),
   approvedRef:stringField(row.approvedRef,'Approval reference',240,prefix),
   invoiceRef:stringField(row.invoiceRef,'Invoice reference',240,prefix)};
 });
}
export function reconcile(input){
 const totals={quote:0,approved:0,expected:0,invoice:0,unapproved:0,extra:0,delta:0,short:0,mismatchCount:0};
 const rows=validateRows(input).map(row=>{
  const expected=row.quote+row.approved;
  const unapproved=row.invoice-expected;
  const extra=Math.max(0,unapproved),short=Math.max(0,-unapproved),delta=row.invoice-row.quote;
  const status=unapproved===0?'match':unapproved>0?'over':'under';
  const computed={...row,expected,unapproved,extra,delta,short,status};
  for(const k of ['quote','approved','expected','invoice','unapproved','extra','delta','short'])totals[k]+=computed[k];
  if(status!=='match')totals.mismatchCount++;
  return computed;
 });
 return {rows,totals};
}
// Formula defense applies to user-supplied text, not numeric cells.
function csvText(value){
 const unsafe=/^[\s\u200B-\u200D\u2060\uFEFF]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/u.test(value)||/^[\t\r\n]/u.test(value);
 return '"'+(unsafe?"'":'')+value.replaceAll('"','""')+'"';
}
export function exportCsv(input){
 const {rows}=reconcile(input);
 const head=['Line item','Original quote (USD)','Approved changes (USD)','Expected (USD)','Final invoice (USD)','Invoice vs. expected (USD)','Invoice vs. quote (USD)','Status','Quote source','Approval source','Invoice source'];
 return [head.map(csvText).join(','),...rows.map(r=>[
  csvText(r.label),exactDollars(r.quote),exactDollars(r.approved),exactDollars(r.expected),exactDollars(r.invoice),exactDollars(r.unapproved),exactDollars(r.delta),csvText(r.status),csvText(r.quoteRef),csvText(r.approvedRef),csvText(r.invoiceRef)
 ].join(','))].join('\r\n')+'\r\n';
}
export const demo=Object.freeze([
 {id:'demo-1',label:'Site prep & removal',quote:120000,approved:0,invoice:120000,quoteRef:'Quote Q-104 · line 1',approvedRef:'',invoiceRef:'Invoice INV-118 · line 1'},
 {id:'demo-2',label:'Framing & blocking',quote:280000,approved:48000,invoice:328000,quoteRef:'Quote Q-104 · line 2',approvedRef:'Approved change CO-02 · extra blocking',invoiceRef:'Invoice INV-118 · line 2'},
 {id:'demo-3',label:'Deck boards & trim',quote:310000,approved:0,invoice:326000,quoteRef:'Quote Q-104 · line 3',approvedRef:'',invoiceRef:'Invoice INV-118 · line 3'},
 {id:'demo-4',label:'Stairs & final cleanup',quote:132000,approved:0,invoice:132000,quoteRef:'Quote Q-104 · line 4',approvedRef:'',invoiceRef:'Invoice INV-118 · line 4'}
].map(Object.freeze));
