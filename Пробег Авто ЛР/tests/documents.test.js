'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const PizZip=require('pizzip');
const {buildConsent}=require('../consent');
const {buildContract}=require('../contract');
const {contractFilename}=require('../document-filenames');
const {fixture,longFixture}=require('./fixtures');
const consentTemplate=path.join(__dirname,'../templates/consent.docx');
const contractTemplate=path.join(__dirname,'../templates/contract.docx');
function documentXml(buffer){return new PizZip(buffer).file('word/document.xml').asText()}
function plain(xml){return xml.replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\u00a0/g,' ')}

test('contract filename reorders surname-first input and keeps number',()=>{
 assert.equal(contractFilename({...fixture,number:'123'}),'№123_Договор_Испытательный_Тест_Макетович.docx');
 assert.equal(contractFilename({...fixture,number:'№ 123'}),'№123_Договор_Испытательный_Тест_Макетович.docx');
 assert.equal(contractFilename({...fixture,fullName:'Испытательный Тест'}),'№TEST-001_Договор_Испытательный_Тест.docx');
});
test('contract filename strips forbidden Windows characters and limits length',()=>{
 const name=contractFilename({...longFixture,number:'№12/3:*?<>|"\\\u0001',fullName:longFixture.fullName+' А'.repeat(300)});
 assert.ok(name.startsWith('№123_Договор_'));
 assert.ok(name.endsWith('.docx'));
 assert.ok(name.length<=185);
 assert.doesNotMatch(name,/[<>:"/\\|?*\x00-\x1f]/);
});
for(const data of [fixture,longFixture]){
 test(`consent is an editable Word document and fills only top fields (${data.number})`,()=>{
  const buffer=buildConsent(consentTemplate,data),xml=documentXml(buffer),text=plain(xml);
  assert.equal(buffer.subarray(0,2).toString(),'PK');
  assert.ok(text.includes(data.fullName));assert.ok(text.includes(data.address));assert.ok(text.includes(data.passportAuthority));
  assert.ok(text.includes('00 00 000000'));assert.ok(text.includes('20.02.2010'));
  assert.equal(text.split(data.fullName).length-1,1);
  const footer=text.slice(text.indexOf('Подпись субъекта (представителя субъекта)'));
  assert.doesNotMatch(footer,/2026|Испытательный|00 00|000000/);
  assert.ok(footer.includes('________ г.'));assert.ok(footer.includes('полностью, подпись'));
  assert.ok(text.includes('Выражаю ______________________ на трансграничную передачу моих персональных данных.'));
  assert.ok(text.includes('(согласие/несогласие)'));
  assert.doesNotMatch(xml,/<w:drawing|<w:pict|<w:documentProtection/);
  assert.doesNotMatch(text,/\{(?:fullName|address|passport)/);
 });
 test(`used-car contract fills its own fields and dates (${data.number})`,()=>{
  const xml=documentXml(buildContract(contractTemplate,data)),text=plain(xml);
  for(const value of [data.fullName,data.address,data.payment,data.engine,data.phone])assert.ok(text.replace(/\u00a0/g,' ').includes(value.replace(/\u00a0/g,' ')),value);
  const paras=xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)||[];
  const headings=paras.filter(p=>plain(p).startsWith('Приложение № '));
  assert.equal(headings.length,3);
  assert.deepEqual(headings.map(h=>plain(h)),['Приложение № 1','Приложение № 2','Приложение № 3']);
  for(const h of headings){assert.match(h,/<w:pageBreakBefore\s*\/>/);assert.match(h,/<w:jc w:val="left"\/>/);}
  assert.doesNotMatch(xml,/<w:br w:type="page"/);
  assert.doesNotMatch(text,/«27» октября 2026|«22» октября 2026|Телефон \+7.950.688/);
  const date=`«${data.date.slice(8,10)}» октября ${data.date.slice(0,4)} г.`;
  assert.equal(text.split(date).length-1,5,'contract date appears in the title, three appendix headers and the report contract reference');
  assert.equal((text.match(/«__» ____________ 202_ г\./g)||[]).length,2,'report signing dates remain blank');
  assert.match(text,/1\.4 Год выпуска/);
  const tables=xml.match(/<w:tbl[ >][\s\S]*?<\/w:tbl>/g);
  const rows=tables[1].match(/<w:tr[ >][\s\S]*?<\/w:tr>/g);
  assert.ok(rows.some(row=>plain(row).includes('1.5 Объем или мощность двигателя')&&plain(row).includes(data.engine)));
  assert.ok(rows.some(row=>plain(row).startsWith('1.11 Пробег')&&!plain(row).includes('1.12. Размер платежа')));
 });
}
test('generation never reuses a previous client or autofills a signature',()=>{
 const previous={...fixture,fullName:'Первый-Синтетический Тест Старый',address:'Старый-Адрес-Синтетический'};
 buildConsent(consentTemplate,previous);buildContract(contractTemplate,previous);
 for(const buffer of [buildConsent(consentTemplate,longFixture),buildContract(contractTemplate,longFixture)]){
  const zip=new PizZip(buffer);
  for(const file of Object.keys(zip.files).filter(name=>name.endsWith('.xml'))){
   assert.doesNotMatch(zip.file(file).asText(),/Первый-Синтетический|Старый-Адрес-Синтетический/);
  }
 }
});
test('vehicle details can be left blank and the contract still generates',()=>{
 const data={...fixture};
 for(const key of ['body','brand','model','carYear','engine','engineType','drive','gearbox','configuration','color','mileage','vin','carPrice','payment','other'])data[key]='';
 const xml=documentXml(buildContract(contractTemplate,data));
 const text=plain(xml);
 for(const key of ['body','brand','model','carYear','engine','engineType','drive','gearbox','configuration','color','mileage','vin','carPrice','payment','other'])assert.doesNotMatch(text,new RegExp(`\\{${key}\\}`));
 assert.ok(text.includes(data.fullName));
});
test('documents can be generated with omitted client fields but reject invalid dates',()=>{
 assert.equal(buildConsent(consentTemplate,{}).subarray(0,2).toString(),'PK');
 assert.equal(buildContract(contractTemplate,{}).subarray(0,2).toString(),'PK');
 assert.throws(()=>buildConsent(consentTemplate,{...fixture,passportDate:'2026-02-30'}),/неверная дата/);
 assert.throws(()=>buildContract(contractTemplate,{...fixture,date:'2026-02-30'}),/неверная дата/);
});

test('gearbox value remains inside its table cell',()=>{
 const xml=documentXml(buildContract(contractTemplate,{...fixture,gearbox:'Вариатор'}));
 const paragraph=xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g).find(p=>p.includes('Вариатор'));
 assert.ok(paragraph);assert.match(paragraph,/<w:ind w:left="0" w:right="0" w:firstLine="0"\/>/);
 assert.doesNotMatch(paragraph,/<w:ind[^>]*w:left="-/);
});
test('principal passport details keep punctuation and collapse accidental extra spaces',()=>{
 const data={...fixture,fullName:'  Испытательный   Тест   Макетович  ',
  passportAuthority:' Тестовое   отделение   МВД ',address:'г.  Тестовый,   ул. Примерная, д. 1 '};
 const text=plain(documentXml(buildContract(contractTemplate,data)));
 assert.ok(text.includes('Испытательный Тест Макетович, 15.01.1990 года рождения, паспорт 00 00 000000, выдан Тестовое отделение МВД, дата выдачи 20.02.2010, код подразделения: 000-000, зарегистрированный(ая) по адресу: г. Тестовый, ул. Примерная, д. 1'));
});
test('vehicle criteria and the found car report fill independently',()=>{
 const xml=documentXml(buildContract(contractTemplate,fixture));
 const tables=xml.match(/<w:tbl[ >][\s\S]*?<\/w:tbl>/g);
 for(const key of ['body','brand','model','carYear','engine','engineType','drive','gearbox','configuration','color','mileage','carPrice','other']){
  assert.ok(plain(tables[1]).includes(fixture[key]),key);
  const reportKey='report'+key[0].toUpperCase()+key.slice(1);
  assert.ok(plain(tables[3]).includes(fixture[reportKey]),reportKey);
 }
 assert.ok(plain(tables[3]).includes(fixture.reportVin));
 assert.ok(!plain(tables[1]).includes(fixture.reportModel));
 assert.ok(!plain(tables[3]).includes(fixture.model));
 const rows=tables[1].match(/<w:tr[ >][\s\S]*?<\/w:tr>/g);
 assert.equal(plain(rows.find(row=>plain(row).startsWith('1.11 Пробег'))),'1.11 Пробег (при наличии)35 000');
 const paras=tables[0].match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g);
 assert.ok(paras.some(p=>plain(p).startsWith('Принципал: '+fixture.fullName+', 15.01.1990')));
});
test('unfilled found-car report does not reuse the selection criteria',()=>{
 const data={...fixture};for(const key of Object.keys(data))if(key.startsWith('report'))delete data[key];
 const tables=documentXml(buildContract(contractTemplate,data)).match(/<w:tbl[ >][\s\S]*?<\/w:tbl>/g);
 assert.ok(plain(tables[1]).includes(data.model));
 assert.ok(!plain(tables[3]).includes(data.model));
 assert.doesNotMatch(plain(tables[3]),/\{report/);
});
test('every contract reference uses the manager date and month',()=>{
 for(const [date,expected] of [['2027-02-09','«09» февраля 2027 г.'],['2028-12-31','«31» декабря 2028 г.']]){
  const text=plain(documentXml(buildContract(contractTemplate,{...fixture,date})));
  assert.equal(text.split(expected).length-1,5);
  assert.equal((text.match(/«__» ____________ 202_ г\./g)||[]).length,2);
 }
});
