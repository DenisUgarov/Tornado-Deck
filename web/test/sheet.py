"""Склеивает снимки экранов в три обзорных листа."""
import pathlib
from PIL import Image
D=pathlib.Path(__file__).resolve().parent.parent/'shots'
I=lambda n,w:(lambda im:im.resize((w,round(im.height*w/im.width))))(Image.open(D/n).convert("RGB"))
def sh(o,names,w,cols):
    a=[I(n,w) for n in names]; h=max(x.height for x in a); r=-(-len(a)//cols); s=Image.new("RGB",(cols*(w+12),r*(h+12)),"#888")
    for i,x in enumerate(a): s.paste(x,((i%cols)*(w+12),(i//cols)*(h+12)))
    s.save(D/o)
sh('A.png',[f'tablet-tall-{i}.png' for i in range(6)],640,3)
sh('B.png',['phone-0.png','phone-2.png','phone-3.png','demo-night.png'],460,4)
sh('C.png',['pc-0.png','tablet-2.png','phone-wide-2.png','tablet-3.png'],960,2)
