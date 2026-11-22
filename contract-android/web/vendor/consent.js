'use strict';
const fs = require('fs');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');
const {formatDate} = require('./contract');

function buildConsent(templatePath, data) {
 const clean=key=>String(data[key]??'').trim();
 const values={
  fullName:clean('fullName'),
  passportText:[clean('passportSeries'),clean('passportNumber')].filter(Boolean).join(' '),
  passportDateText:formatDate(data.passportDate),
  passportAuthority:clean('passportAuthority'),
  passportCode:clean('passportCode'),
  address:clean('address')
 };
 const doc=new Docxtemplater(new PizZip(fs.readFileSync(templatePath)), {
  paragraphLoop:true,linebreaks:true,
  nullGetter:()=>{throw new Error('В шаблоне согласия обнаружено незаполненное поле.')}
 });
 doc.render(values);
 return doc.getZip().generate({type:'nodebuffer',compression:'DEFLATE'});
}
module.exports={buildConsent};
