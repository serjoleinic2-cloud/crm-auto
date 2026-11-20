from pathlib import Path
from docx import Document
r=Path(__file__).resolve().parents[1]
source=Document(r/'sources/contract-source.docx');target=Document(r/'templates/contract.docx')
texts=[p.text for p in target.paragraphs]
changed={1,3,5,14,15,16,18,20,96,117,124}
for i,p in enumerate(source.paragraphs):
 if i not in changed and p.text.strip():
  assert p.text in texts,(i,p.text)
for i in [1,2]:
 assert target.tables[0].cell(i,0).text==source.tables[0].cell(i,0).text
for j in [2,3]:
 for row in range(4):
  assert target.tables[j].cell(row,0).text==source.tables[j].cell(row,0).text
alltext=' '.join(texts)+str([c.text for t in target.tables for row in t.rows for c in row.cells])
assert 'НДС 5%' not in alltext and alltext.count('НДС 7%')==2
assert 'Хоменко Евгения Андреевича' in alltext and 'Смолин' not in alltext
print('PASS all fixed legal paragraphs and company cells equal the new source')
