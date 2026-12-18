import assert from 'node:assert/strict';
import test from 'node:test';
import {demo,reconcile,validateRows,parseMoney,formatMoney,exportCsv,MAX_ROWS,MAX_CENTS} from './engine.mjs';
const row=(p={})=>({id:'a',label:'Flooring',quote:10000,approved:0,invoice:10000,...p});
test('porch demo separates the $640 increase into approved and unresolved amounts',()=>{
 const r=reconcile(demo);
 assert.deepEqual(r.totals,{quote:842000,approved:48000,expected:890000,invoice:906000,unapproved:16000,extra:16000,delta:64000,short:0,mismatchCount:1});
 assert.deepEqual(r.rows.map(r=>r.status),['match','match','over','match']);
 assert(!Object.hasOwn(demo[0],'status'));
});
test('offsetting differences remain individually visible',()=>{
 const r=reconcile([row({invoice:10200}),row({id:'b',approved:-3500,invoice:6300}),row({id:'c',approved:-10000,invoice:0})]);
 assert.deepEqual(r.rows.map(r=>r.status),['over','under','match']);
 assert.equal(r.totals.unapproved,0);assert.equal(r.totals.extra,200);assert.equal(r.totals.short,200);assert.equal(r.totals.mismatchCount,2);
});
test('signed invoice credits are preserved',()=>{
 const r=reconcile([row({quote:0,invoice:-1500})]);
 assert.equal(r.totals.invoice,-1500);assert.equal(r.totals.short,1500);assert.equal(r.rows[0].status,'under');
});
test('an empty workspace has zero totals and a valid CSV header',()=>{
 assert.deepEqual(reconcile([]).rows,[]);assert(Object.values(reconcile([]).totals).every(v=>v===0));assert.equal(exportCsv([]).split('\r\n').length,2);
});
test('cent arithmetic and parsing stay exact',()=>{
 for(const [input,expected] of [['$1,005.07',100507],['-$17.09',-1709],['100.1',10010],['0.29',29],['-0',0],[' $0.01 ',1],['1,000,000,000.00',MAX_CENTS]])assert.equal(parseMoney(input),expected);
 assert.equal(formatMoney(-100507),'-$1,005.07');
 assert.equal(formatMoney(MAX_ROWS*MAX_CENTS*2),'$2,000,000,000,000.00');
 for(const v of ['','1.234','1,00','+13','12e2','1,000,000,000.01','Infinity',null,{},'0x2'])assert.throws(()=>parseMoney(v));
 assert.throws(()=>formatMoney(9.32));
});
test('invalid workspace rows cannot overrun totals or override canonical fields',()=>{
 for(const x of [null,{rows:[]},[{}],new Array(2),[row({id:' '})],[row({quote:'100'})],[row({approved:-10001})],[row({quote:-1})],[row({approved:0.01})],[row({invoice:MAX_CENTS+1})],[row({label:'a'.repeat(121)})],[row({invoiceRef:'a\x00b'})],[row(),row()],Array.from({length:MAX_ROWS+1},(_,i)=>row({id:String(i)}))])assert.throws(()=>validateRows(x));
 const [v]=validateRows([row({label:' Flooring ',ignored:'discarded'})]);assert.equal(v.label,'Flooring');assert.equal(v.invoiceRef,'');assert(!Object.hasOwn(v,'ignored'));
});
test('CSV quotes separators and neutralizes text formula prefixes',()=>{
 const csv=exportCsv([row({label:' =1+1',quoteRef:'a, "quoted"',approvedRef:'\u200B@SUM(1,2)',invoiceRef:'\n＋42',approved:-1})]);
 for(const v of ["\"'=1+1\"",'"a, ""quoted"""',"\"'\u200B@SUM(1,2)\"","\"'＋42\"",',100.00,-0.01,99.99,100.00,0.01,0.00,'])assert(csv.includes(v));
});
