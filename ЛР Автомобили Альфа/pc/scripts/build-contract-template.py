"""Only blank client/car/date fields are replaced. Company wording comes from the new source."""
from pathlib import Path
from copy import deepcopy
from docx import Document
from docx.shared import RGBColor, Pt
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
ROOT=Path(__file__).resolve().parents[1]
doc=Document(ROOT/'sources/contract-source.docx')
def put(p,text):
    # Preserve first run properties and paragraph properties for edited variable fields.
    props=deepcopy(p.runs[0]._r.rPr) if p.runs and p.runs[0]._r.rPr is not None else None
    p.clear(); r=p.add_run(text)
    if props is not None:r._r.insert(0,props)
    r.font.color.rgb=RGBColor(0,0,0)
ps=doc.paragraphs
put(ps[1],'на проведение финансовых операций № {number}')
put(ps[3],'г. Москва\t«{day}» {month} {year} г.')
ps[3].paragraph_format.tab_stops.add_tab_stop(__import__('docx').shared.Cm(15.8),__import__('docx').enum.text.WD_TAB_ALIGNMENT.RIGHT)
intro=ps[5].text
start=intro.index('___________,')
end=intro.index(', именуемый (ая)',start)
put(ps[5],intro[:start]+'{clientDetails}'+intro[end:])
text=ps[5].text
company='Общество с ограниченной ответственностью «ЛР Автомобили»,'
ps[5].clear();ps[5].add_run(company).bold=True;ps[5].add_run(text[len(company):]).bold=False
put(ps[14],'Принципал ведет переписку с только с одного адреса электронной почты: {email}')
ps[15]._element.getparent().remove(ps[15]._element)
put(ps[16],ps[16].text.replace('_________________________','{agentEmail}'))
put(ps[18],ps[18].text.replace('_________________________','{phone}'))
put(ps[20],ps[20].text.replace('_________________________','{managerPhone}'))
for i in [96,117]:put(ps[i],'№ {number} от «{day}» {month} {year} г.')
put(ps[124],ps[124].text.replace('_______________','{fullName}'))
# The details in the supplied sample are left blank; add the same client data used in the introduction.
cell=doc.tables[0].cell(1,1); cp=cell.paragraphs
put(cp[1],cp[1].text.replace('_______________','{inn}'))
put(cp[2],cp[2].text.replace('_______________','{phone}'))
p=OxmlElement('w:p');cp[1]._p.addprevious(p)
from docx.text.paragraph import Paragraph
put(Paragraph(p,cell),'{clientDetails}')
blank=OxmlElement('w:p');cp[1]._p.addprevious(blank)
for table in doc.tables:
 for row in table.rows:
  for cell in row.cells:
   for p in cell.paragraphs:
    if '_._. ______' in p.text:put(p,p.text.replace('_._. ______','{shortName}'))
fields=['body','brand','model','carYear','engine','engineType','drive','gearbox','configuration','color','mileage','payment','other']
for row,key in zip(doc.tables[1].rows[1:],fields):
 p=row.cells[1].paragraphs[0];put(p,'{'+key+'}')
 p.paragraph_format.left_indent=Pt(0);p.paragraph_format.right_indent=Pt(0);p.paragraph_format.first_line_indent=Pt(0)
# Fill the principal signature labels in all three signature tables.
import re
for table in [doc.tables[0],doc.tables[2],doc.tables[3]]:
 cell=table.rows[-1].cells[1]
 for p in cell.paragraphs:
  if '/' in p.text and '_' in p.text:
   put(p,re.sub(r'(?<=/)\s*[_ .]+\s*(?=/)', ' {shortName} ',p.text))
# The introduction uses the contract font even where the sample's run formatting is mixed.
for r in ps[5].runs:r.font.name='Times New Roman';r.font.size=Pt(12)
# Appendix date lines wrap within their own right-hand heading block.
from docx.shared import Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
for start in [92,113]:
 for i in range(start,start+5):
  p=ps[i];p.alignment=WD_ALIGN_PARAGRAPH.LEFT
  p.paragraph_format.left_indent=Cm(8.5);p.paragraph_format.right_indent=Pt(0);p.paragraph_format.first_line_indent=Pt(0)
  p.paragraph_format.space_after=Pt(0);p.paragraph_format.keep_with_next=i<start+4
doc.tables[1].cell(12,0).paragraphs[0].alignment=WD_ALIGN_PARAGRAPH.LEFT
# Attach page starts to actual appendix headings, without accumulated spacer paragraphs.
body=doc._element.body
for p in list(doc.paragraphs):
 if p.text.strip() in ['Приложение № 1','Приложение № 2']:
  p.paragraph_format.page_break_before=True
  for br in list(p._p.iter(qn('w:br'))):
   if br.get(qn('w:type'))=='page':br.getparent().remove(br)
  prev=p._p.getprevious()
  while prev is not None and prev.tag==qn('w:p') and not ''.join(prev.itertext()).strip():
   remove=prev;prev=prev.getprevious();body.remove(remove)
# Remove cached rendered breaks, not authored text.
for br in list(body.iter(qn('w:lastRenderedPageBreak'))):br.getparent().remove(br)
# Source colors identify amended company details; final printable text is black.
for p in doc._element.iter(qn('w:r')):
 from docx.text.run import Run
 run=Run(p,doc);run.font.color.rgb=RGBColor(0,0,0)
# New principal details inherit the normal contract font instead of Word's default UI font.
for table in doc.tables:
 for row in table.rows:
  for cell in row.cells:
   for p in cell.paragraphs:
    if '{' in p.text:
     for r in p.runs:r.font.name='Times New Roman';r.font.size=Pt(12)
# No source placeholder or vehicle example may remain as client data.
for p in doc.paragraphs:
 for r in p.runs:r.font.color.rgb=RGBColor(0,0,0)
doc.core_properties.author='';doc.core_properties.last_modified_by='';doc.core_properties.comments=''
doc.save(ROOT/'templates/contract.docx')
print('Built new-company contract template without rewriting its legal clauses')
