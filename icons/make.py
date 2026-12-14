import pathlib
from playwright.sync_api import sync_playwright
W=pathlib.Path('F:/Projects/DEN-FLIGHT'); O=W/'icons'; O.mkdir(exist_ok=True)
# самолёт сверху, нос вверх, центр 0,0, размах 2*46
PL='M0-50C5-50 7-43 7-35V-14L46 10V20L7 9V31L19 41V48L0 43L-19 48V41L-7 31V9L-46 20V10L-7-14V-35C-7-43-5-50 0-50Z'
def plane(x,y,s,r=0,f='#fff',e=''): return f'<path d="{PL}" transform="translate({x} {y}) rotate({r}) scale({s})" fill="{f}" {e}/>'
K,P,G,C='#000','#fff','#2eb923','#292b30'
def bg(c): return f'<rect width="256" height="256" fill="{c}"/>'
import math
def ticks(n,r1,r2,w,c,major=0):
    o=''
    for i in range(n):
        a=math.radians(i*360/n); R=r1-(8 if major and i%major==0 else 0); o+=f'<path d="M{128+R*math.sin(a):.1f} {128-R*math.cos(a):.1f}L{128+r2*math.sin(a):.1f} {128-r2*math.cos(a):.1f}" stroke="{c}" stroke-width="{w}"/>'
    return o
T=lambda x,y,s,t,c,ex='': f'<text x="{x}" y="{y}" font-family="B" font-weight="700" font-size="{s}" text-anchor="middle" fill="{c}" {ex}>{t}</text>'
I=[
('Самолёт',bg(K)+plane(128,130,1.75,45)),
('Самолёт на бумаге',bg(P)+plane(128,130,1.75,45,K)),
('Компас',bg(K)+f'<circle cx="128" cy="128" r="88" fill="none" stroke="{P}" stroke-width="7"/>'+ticks(12,74,84,7,P,3)+plane(128,130,1.05,0)),
('Авиагоризонт',bg(K)+f'<clipPath id="h"><circle cx="128" cy="128" r="86"/></clipPath><g clip-path="url(#h)"><g transform="rotate(-14 128 128)"><rect x="0" y="0" width="256" height="128" fill="{P}"/><rect x="0" y="128" width="256" height="128" fill="{C}"/><path d="M104 96h48M112 74h32" stroke="{K}" stroke-width="7"/><path d="M104 160h48" stroke="{P}" stroke-width="7"/></g></g><circle cx="128" cy="128" r="86" fill="none" stroke="{P}" stroke-width="7"/><path d="M58 128h42l14 18M198 128h-42l-14 18" stroke="{G}" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="128" cy="128" r="7" fill="{G}"/>'),
('Взлётная полоса',bg(C)+f'<path d="M98 40h60l46 176H52Z" fill="{K}"/><path d="M128 52v22M128 92v28M128 138v32" stroke="{P}" stroke-width="9"/><path d="M76 206l5-26M97 206l3-26M159 206l-3-26M180 206l-5-26" stroke="{P}" stroke-width="9"/><path d="M98 40L52 216M158 40l46 176" stroke="{P}" stroke-width="6"/>'+plane(128,124,1.0,0,G,f'stroke="{K}" stroke-width="7" paint-order="stroke"')),
('Буква D и самолёт',bg(K)+f'<path d="M62 46h58c52 0 84 32 84 82s-32 82-84 82H62Z" fill="{P}"/>'+plane(126,130,1.15,45,K)),
('Хвост самолёта',bg(K)+f'<path d="M58 198L134 52c4-8 10-12 18-12h44l-18 158Z" fill="{P}"/><path d="M88 140h97l-3.400 30H72.500Z" fill="{G}"/>'+f'<path d="M44 198h168" stroke="{P}" stroke-width="12" stroke-linecap="round"/>'),
('Маршрут',bg(C)+f'<path d="M62 186C70 110 112 84 160 88" fill="none" stroke="{P}" stroke-width="9" stroke-dasharray="3 19" stroke-linecap="round"/><circle cx="62" cy="192" r="17" fill="none" stroke="{G}" stroke-width="10"/>'+plane(176,84,.95,72)),
('DEN Flight',bg(K)+T(128,120,84,'DEN',P)+f'<rect x="46" y="140" width="164" height="60" rx="8" fill="{G}"/>'+T(128,184,42,'FLIGHT',K)),
('Взлёт',bg(P)+f'<path d="M46 198h164" stroke="{K}" stroke-width="12" stroke-linecap="round"/><g transform="translate(130 118) rotate(-20)"><path d="M-84-4C-84-16-74-18-62-18L-84-52h18l34 34H46c26 0 42 10 42 20S72 22 46 22H-58C-76 22-84 10-84-4Z" fill="{K}"/><path d="M-14 4H24L-20 58H-40Z" fill="{K}" stroke="{P}" stroke-width="6" stroke-linejoin="round"/><path d="M60-4h14" stroke="{P}" stroke-width="7" stroke-linecap="round"/></g>'),
]

J=[
('Лайнер спереди',bg(K)+f'<path d="M128 56c5 0 8 4 9 12l3 38h-24l3-38c1-8 4-12 9-12Z" fill="{P}"/><path d="M106 134L24 120v9l84 24h40l84-24v-9l-82 14Z" fill="{P}"/><circle cx="128" cy="136" r="33" fill="{P}"/><path d="M106 128l7-12h30l7 12-22 5Z" fill="{K}"/><circle cx="76" cy="156" r="16" fill="{P}"/><circle cx="76" cy="156" r="8" fill="{G}"/><circle cx="180" cy="156" r="16" fill="{P}"/><circle cx="180" cy="156" r="8" fill="{G}"/><path d="M128 168v24M104 166l-6 22M152 166l6 22" stroke="{P}" stroke-width="8" stroke-linecap="round"/>'),
('Иллюминатор',bg(P)+f'<clipPath id="h"><rect x="72" y="42" width="112" height="172" rx="54"/></clipPath><g clip-path="url(#h)"><rect x="60" y="30" width="140" height="200" fill="{K}"/><circle cx="148" cy="92" r="18" fill="{G}"/><path d="M60 168c18-18 36-18 50-4 14-20 40-20 52 0 12-8 24-8 40 2v60H60Z" fill="{P}"/></g><rect x="72" y="42" width="112" height="172" rx="54" fill="none" stroke="{K}" stroke-width="13"/>'),
('Радар',bg(K)+f'<path d="M128 128L128 38A90 90 0 0 1 206 83Z" fill="{G}" opacity=".5"/><circle cx="128" cy="128" r="90" fill="none" stroke="{P}" stroke-width="7"/><circle cx="128" cy="128" r="50" fill="none" stroke="{P}" stroke-width="4"/><path d="M128 128L206 83" stroke="{G}" stroke-width="9" stroke-linecap="round"/><circle cx="128" cy="128" r="9" fill="{P}"/>'+plane(92,166,.42,-40)+f'<circle cx="152" cy="76" r="9" fill="{P}"/>'),
('Ночной рейс',bg(C)+f'<circle cx="134" cy="124" r="84" fill="{P}"/>'+plane(130,130,1.12,55,K,f'stroke="{C}" stroke-width="0"')+f'<circle cx="52" cy="62" r="5" fill="{P}"/><circle cx="78" cy="34" r="4" fill="{P}"/><circle cx="212" cy="206" r="5" fill="{P}"/>'),
('Крылья пилота',bg(K)+''.join(f'<path d="M{128+s*38} {98+k*19}H{128+s*(112-k*16)}l{-s*12} 13H{128+s*38}Z" fill="{P}"/>' for s in (-1,1) for k in range(4))+f'<circle cx="128" cy="128" r="36" fill="{G}"/>'+plane(128,129,.52,0,K)),
('Торнадо',bg(K)+''.join(f'<path d="M{a} {y}H{b}" stroke="{c}" stroke-width="15" stroke-linecap="round"/>' for a,b,y,c in ((44,204,54,P),(66,212,83,P),(84,196,112,G),(86,166,141,P),(78,138,170,P),(98,126,199,P)))),
('Планшет пилота',bg(C)+f'<rect x="58" y="36" width="140" height="184" rx="18" fill="{P}"/><rect x="71" y="52" width="114" height="136" rx="5" fill="{K}"/><circle cx="128" cy="204" r="6" fill="{K}"/>'+plane(128,118,.98,35,G)),
('Бумажный самолёт',bg(P)+f'<path d="M36 122L222 44L168 208L118 160Z" fill="{K}"/><path d="M118 160L222 44L104 148L108 204Z" fill="{G}"/><path d="M108 204L118 160L140 181Z" fill="{K}"/>'),
('Высотомер',bg(K)+f'<circle cx="128" cy="128" r="92" fill="{P}"/>'+ticks(10,66,82,9,K)+f'<path d="M128 128L170 72" stroke="{K}" stroke-width="13" stroke-linecap="round"/><path d="M128 128L94 148" stroke="{G}" stroke-width="17" stroke-linecap="round"/><circle cx="128" cy="128" r="14" fill="{K}"/>'),
('Вокруг света',bg(C)+f'<circle cx="122" cy="136" r="68" fill="none" stroke="{P}" stroke-width="7"/><ellipse cx="122" cy="136" rx="30" ry="68" fill="none" stroke="{P}" stroke-width="5"/><path d="M54 136H190M63 102H181M63 170H181" stroke="{P}" stroke-width="5"/><path d="M34 190C80 206 168 168 196 92" fill="none" stroke="{C}" stroke-width="24"/><path d="M34 190C80 206 160 172 188 106" fill="none" stroke="{G}" stroke-width="9" stroke-linecap="round"/>'+plane(200,72,.82,22,P,f'stroke="{C}" stroke-width="12" paint-order="stroke"')),
]
def st(d,w=10,c=P,e=''): return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" {e}/>'
def tor(rows,w=14,c=P): return ''.join(st(f'M{a} {y}H{b}',w,c) for a,b,y in rows)
M=[
('Торнадо и самолёт',bg(K)+tor(((40,130,84),(58,160,110),(76,154,136),(84,138,162),(80,120,188),(94,112,213)),13)+plane(190,68,.86,48)),
('Буква T, полоса',bg(P)+f'<path d="M44 46H212V96H162L174 212H82L94 96H44Z" fill="{K}"/>'+st('M128 112v16M128 146v18M128 182v20',9)),
('Монограмма TD',bg(K)+f'<path d="M34 62H138V90H101V196H70V90H34Z" fill="{P}"/><path d="M118 108H146C150 108 152 106 152 102V62H158C202 62 224 90 224 129S202 196 158 196H118ZM149 124V170H158C180 170 192 154 192 129 192 112 186 99 176 93V100C176 116 166 124 152 124Z" fill="{P}" fill-rule="evenodd"/>'),
('День и ночь',bg(P)+f'<path d="M0 256L256 0V256Z" fill="{K}"/><clipPath id="h"><path d="M0 256L256 0H0Z"/></clipPath>'+plane(128,128,1.75,-45,P)+f'<g clip-path="url(#h)">'+plane(128,128,1.75,-45,K)+'</g>'),
('Контур',bg(K)+plane(128,132,1.68,45,'none',f'stroke="{P}" stroke-width="5.500" stroke-linejoin="round"')),
('Вихрь',bg(K)+'<g transform="translate(-26 -14) scale(1.12)">'+st('M128 128c0-10 14-12 20-2 8 14-4 32-22 32-24 0-38-22-32-44 8-28 40-40 66-28 34 16 44 56 28 86',12)+st('M128 128c0 10-14 12-20 2',12)+plane(176,194,.8,208)+'</g>'),
('Горизонт',f'<rect width="256" height="256" fill="{P}"/><path d="M0 150L256 106V256H0Z" fill="{K}"/>'+st('M40 128h52l20 22M216 128h-52l-20 22',22,P)+st('M40 128h52l20 22M216 128h-52l-20 22',11,K)+f'<circle cx="128" cy="128" r="13" fill="{P}"/><circle cx="128" cy="128" r="7" fill="{K}"/>'),
('Хвост с торнадо',bg(P)+f'<path d="M42 204L132 46c4-7 10-10 18-10h56l-20 168Z" fill="{K}"/>'+tor(((130,186,74),(124,182,96),(126,172,118),(122,158,140),(118,142,162),(124,134,183)),10)),
('Компас',bg(P)+f'<circle cx="128" cy="128" r="96" fill="{K}"/>'+ticks(12,72,84,7,P,3)+plane(128,130,.98,0)),
('Полоса и горизонт',bg(K)+f'<path d="M30 92H226" stroke="{P}" stroke-width="10" stroke-linecap="round"/><path d="M84 92A44 44 0 0 1 172 92Z" fill="{P}"/><path d="M112 108H144L196 222H60Z" fill="{P}"/>'+st('M128 122v12M128 152v18M128 190v24',9,K)),
]
import sys
N0=20 if 'third' in sys.argv else 10 if 'second' in sys.argv else 0; I={0:I,10:J,20:M}[N0]
F='file:///F:/Projects/DEN-EINK-CONTROL-CENTER/fonts/'
css=f'''@font-face{{font-family:B;font-weight:700;src:url({F}B612-Bold.ttf)}}@font-face{{font-family:P;src:url({F}IBMPlexSans-SemiBold.woff2)}}body{{margin:0;background:#8f949c;font-family:P;width:1500px}}'''
def svg(i,w,cls='',n=''): return f'<svg class="{cls}" width="{w}" height="{w}" viewBox="0 0 256 256">{I[i][1].replace("#h",f"#h{n}{i}").replace(chr(34)+"h"+chr(34),f"{chr(34)}h{n}{i}{chr(34)}")}</svg>'
cards=''.join(f'<div class="c"><div class="n">{i+1+N0}</div>{svg(i,216,"a","a")}<div class="r">{svg(i,64,"s","b")}{svg(i,40,"s","c")}</div><p>{I[i][0]}</p></div>' for i in range(10))
html=f'<meta charset="utf-8"><style>{css}.g{{display:grid;grid-template-columns:repeat(5,1fr);gap:22px;padding:26px}}.c{{background:#d9dce1;border-radius:14px;padding:14px 0 10px;display:flex;flex-direction:column;align-items:center;gap:10px}}.n{{font:700 52px/1 B;color:#000}}.a{{border-radius:54px}}.s{{border-radius:25%}}.r{{display:flex;gap:16px;align-items:center}}p{{margin:0;font-size:20px;color:#222}}</style><div class="g">{cards}</div>'
(O/'sheet.html').write_text(html,encoding='utf-8')
for i in range(10): (O/f'{i+1+N0:02}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">{I[i][1]}</svg>',encoding='utf-8')
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(viewport=dict(width=1500,height=900)); g.goto((O/'sheet.html').as_uri()); g.wait_for_timeout(400); g.screenshot(path=str(O/{0:'icons.png',10:'icons-2.png',20:'icons-3.png'}[N0]),full_page=True); b.close()
