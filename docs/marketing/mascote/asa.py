import math
GD='#003833'; G='#004d47'; C='#F6F5F1'; EDGE='#1d716a'
P=[(122,142),(138,126),(168,118),(200,123),(222,137),(240,155),(225,160),(236,174),(219,177),(226,192),(206,189),(182,190),(154,182),(132,166)]
def smooth(pts):
    n=len(pts); d=f'M{pts[0][0]} {pts[0][1]} '
    for i in range(n):
        p0,p1,p2,p3=pts[i-1],pts[i],pts[(i+1)%n],pts[(i+2)%n]
        c1=(p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6); c2=(p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6)
        d+=f'C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]} {p2[1]} '
    return d+'Z'
def inside(x,y,P=P):
    c=False; n=len(P)
    for i in range(n):
        (x1,y1),(x2,y2)=P[i],P[(i+1)%n]
        if (y1>y)!=(y2>y) and x < (x2-x1)*(y-y1)/(y2-y1)+x1: c=not c
    return c
def dist(x,y,P=P):
    best=1e9; n=len(P)
    for i in range(n):
        (x1,y1),(x2,y2)=P[i],P[(i+1)%n]
        dx,dy=x2-x1,y2-y1; t=max(0,min(1,((x-x1)*dx+(y-y1)*dy)/(dx*dx+dy*dy)))
        best=min(best,math.hypot(x-x1-t*dx,y-y1-t*dy))
    return best
def keep_body_dot(x,y,r,P=P):
    return not inside(x,y,P) and dist(x,y,P) > r+4
WDOTS=[(152,146,3),(172,137,3.3),(193,135,3.3),(211,143,3),(160,163,2.8),(181,157,3),(201,158,2.8),(176,176,2.6)]
def wing_svg(el):
    d=smooth(P)
    top='M124 140 C136 126 166 116 200 122 C212 126 220 132 226 140'
    out=(f'<path d="{d}" fill="{GD}"></path>'
         f'<path d="{top}" stroke="{EDGE}" stroke-width="3" fill="none" stroke-linecap="round"></path>'
         f'<path d="M226 160 C214 160 202 161 192 163 M220 177 C208 177 198 177 188 178" stroke="{G}" stroke-width="3" fill="none" stroke-linecap="round"></path>')
    out+=''.join(el(x,y,r,i,.86,C) for i,(x,y,r) in enumerate(WDOTS) if inside(x,y) and dist(x,y)>r+2)
    return out

EXTRA=[(242,178,4),(230,204,4),(236,146,3.5)]
UP=[(150,144),(153,114),(166,90),(184,70),(196,58),(201,71),(211,60),(214,74),(225,68),(221,96),(205,124),(181,151)]
def wing_up_svg(el):
    out=(f'<path d="{smooth(UP)}" fill="{GD}"></path>'
         f'<path d="M154 140 C154 116 164 94 182 74" stroke="{EDGE}" stroke-width="3" fill="none" stroke-linecap="round"></path>'
         f'<path d="M202 74 C198 88 192 100 184 112 M213 78 C210 92 204 104 196 116" stroke="{G}" stroke-width="3" fill="none" stroke-linecap="round"></path>')
    pts=[(170,118,3),(180,98,3),(192,90,2.8),(172,138,2.8),(188,124,2.8)]
    out+=''.join(el(x,y,r,i,.86,C) for i,(x,y,r) in enumerate(pts) if inside(x,y,UP) and dist(x,y,UP)>r+2)
    return out

# ---- asa escolhida: 3 + 5 (contorno claro com penas redondas) ----
from asas_opcoes import LEQUE_D, LEQUE
GL2 = '#1d716a'
def wing_linha_leque():
    return f'<path d="{LEQUE_D}" fill="none" stroke="{GL2}" stroke-width="3.5" stroke-linejoin="round"></path>'
def keep_linha(x, y, r):
    return dist(x, y, LEQUE) > r + 3.5
UP_D = ('M150 144 C150 112 164 86 184 68 C188 62 196 60 199 66 C202 60 210 58 213 64 '
        'C216 60 224 62 224 70 C222 98 206 126 181 151 Z')
def wing_up_linha(el):
    out = (f'<path d="{UP_D}" fill="{G}" stroke="{GL2}" stroke-width="3.5" stroke-linejoin="round"></path>'
           f'<path d="M199 66 C196 80 192 92 186 104 M213 64 C210 80 204 94 196 108" stroke="{GL2}" stroke-width="2.5" fill="none" stroke-linecap="round"></path>')
    pts = [(168, 122, 3.6), (176, 100, 3.2), (166, 140, 3), (190, 120, 3)]
    out += ''.join(el(x, y, r, i, .86, C) for i, (x, y, r) in enumerate(pts) if inside(x, y, UP) and dist(x, y, UP) > r + 2)
    return out
