p='WorkshopView.ts'
s=open(p,encoding='utf-8').read()
s=s.replace("'Bag_' + i, '', -24 + (i % 4) * 118, 94 - Math.floor(i / 4) * 102, 100, 92","'Bag_' + i, '', 10 + (i % 4) * 118, 94 - Math.floor(i / 4) * 102, 100, 92")
open(p,'w',encoding='utf-8').write(s)
print('ok')
