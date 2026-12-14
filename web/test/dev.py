import pathlib
from PIL import Image
D=pathlib.Path(__file__).resolve().parent.parent/'shots'
a=[Image.open(D/f'dev-{n}.png').convert('RGB') for n in('takeoff','wx','atc','more')]
s=Image.new('RGB',(1640,1370*2),'#888')
for i,x in enumerate(a): s.paste(x,((i%2)*820,(i//2)*1370))
s.save(D/'dev.png')
