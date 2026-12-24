# the phone's own payment step, drawn (a test browser has no wallet): test card, double-click, face check, done
import os,cv2,numpy as np,math
from PIL import Image,ImageDraw,ImageFont,ImageFilter
IW,IH=450,980; K=2; INK=(38,35,32); SOFT=(120,113,104); FONT=os.environ.get('FONT','archivo.ttf')
def font(s,w,wd=100):
    f=ImageFont.truetype(FONT,s*K); f.set_variation_by_axes([w,wd] if len(f.get_variation_axes())>1 and 'eight' in str(f.get_variation_axes()[0]['name']) else [wd,w]); return f
def ease(x): x=min(1,max(0,x)); return 1-(1-x)**3
def card(w=330,h=208):
    a=np.zeros((h*K,w*K,3),np.float32); y,x=np.mgrid[0:h*K,0:w*K]; q=(x/(w*K)*.6+y/(h*K)*.4)[...,None]; a=np.float32([196,128,58])*(1-q)+np.float32([104,58,30])*q
    im=Image.fromarray(a.astype(np.uint8)).convert('RGBA'); d=ImageDraw.Draw(im,'RGBA')
    v=Image.new('RGBA',im.size,(0,0,0,0)); ImageDraw.Draw(v).polygon([(0,h*K),(0,150*K),(90*K,112*K),(190*K,152*K),(w*K,96*K),(w*K,h*K)],fill=(255,236,205,38)); im.alpha_composite(v)
    v=Image.new('RGBA',im.size,(0,0,0,0)); ImageDraw.Draw(v).polygon([(0,h*K),(0,182*K),(120*K,150*K),(w*K,186*K),(w*K,h*K)],fill=(255,236,205,30)); im.alpha_composite(v)
    d.text((22*K,18*K),'Test card',font=font(23,700),fill=(255,250,240)); d.text((22*K,160*K),'•••• 4242',font=font(21,600),fill=(255,250,240)); f=font(17,500); t='No money moves'; d.text((w*K-22*K-f.getlength(t),164*K),t,font=f,fill=(255,244,226))
    m=Image.new('L',im.size,0); ImageDraw.Draw(m).rounded_rectangle((0,0,w*K-1,h*K-1),20*K,fill=255); im.putalpha(m); return im
CARD=card()
def face(d,cx,cy,r,p,col):
    """p 0..1: face check running; the brackets, two eyes, a nose and a smile"""
    w=int(4.2*K); L=r*.52; b=r
    for sx in(-1,1):
        for sy in(-1,1):
            X,Y=cx+sx*b,cy+sy*b; R=r*.42
            box=(min(X,X-sx*2*R),min(Y,Y-sy*2*R),max(X,X-sx*2*R),max(Y,Y-sy*2*R)); st={(-1,-1):180,(1,-1):270,(1,1):0,(-1,1):90}[(sx,sy)]
            d.arc(box,st,st+90,fill=col,width=w); d.line((X-sx*R,Y-sy*w/2,X-sx*(R+L*.45),Y-sy*w/2),fill=col,width=w); d.line((X-sx*w/2,Y-sy*R,X-sx*w/2,Y-sy*(R+L*.45)),fill=col,width=w)
    e=r*.36; s=math.sin(p*math.pi*2)*r*.10
    for sx in(-1,1): d.line((cx+sx*e+s,cy-r*.36,cx+sx*e+s,cy-r*.12),fill=col,width=w)
    d.line((cx+s*1.3,cy-r*.34,cx+s*1.3,cy+r*.10),fill=col,width=w); d.line((cx+s*1.3,cy+r*.10,cx+s*1.3-r*.12,cy+r*.10),fill=col,width=w); d.arc((cx-r*.42+s,cy-r*.22,cx+r*.42+s,cy+r*.50),35,145,fill=col,width=w)
def pay(im,t,t0,clicks,scan,done,end):
    """im: the app's screen (RGB, 450x980). t0 sheet comes up, clicks = the two presses, scan starts, done = tick, end = sheet leaves"""
    if t<t0 or t>=end+.22: return im
    e=ease((t-t0)/.34)*(1-ease((t-end)/.22)); H=548; o=(im*(1-.42*e)).astype(np.uint8); S=Image.new('RGBA',(IW*K,H*K),(0,0,0,0)); d=ImageDraw.Draw(S)
    d.rounded_rectangle((0,0,IW*K-1,(H+60)*K),38*K,fill=(248,247,245,255)); S.alpha_composite(CARD,((IW-330)*K//2,30*K))
    f=font(21,500); d.text((60*K,262*K),'Moreeb Shots, 1 photo',font=f,fill=SOFT); f=font(31,700); t1='AED 25.00'; d.text((60*K,290*K),t1,font=f,fill=INK)
    d.line((60*K,342*K,(IW-60)*K,342*K),fill=(222,217,209),width=K)
    cx,cy=IW*K//2,404*K; label='Double-click to pay'
    if t>=done:
        g=ease((t-done)/.2); r=33*K*(.7+.3*g); d.ellipse((cx-r,cy-r,cx+r,cy+r),fill=INK); q=r*.44; d.line([(cx-q,cy+q*.05),(cx-q*.25,cy+q*.75),(cx+q,cy-q*.7)],fill=(255,255,255),width=int(5.5*K),joint='curve'); label='Done'
    elif t>=scan: face(d,cx,cy,31*K,(t-scan)/max(.01,done-scan),INK); label='Checking your face'
    else:   # a phone with its side button, pressed twice
        d.rounded_rectangle((cx-20*K,cy-34*K,cx+20*K,cy+34*K),9*K,outline=INK,width=int(3.6*K)); on=any(0<=t-c<.11 for c in clicks); x=cx+(23 if on else 27)*K; d.rounded_rectangle((x,cy-18*K,x+5*K,cy+4*K),2*K,fill=(196,112,40) if on else INK)
    f=font(22,600); d.text((cx-f.getlength(label)/2,452*K),label,font=f,fill=INK)
    S=S.resize((IW,H),Image.LANCZOS); y=int(IH-H*e); h=min(H,IH-y)
    if h>0: s=np.asarray(S)[:h]; a=s[...,3:4].astype(np.float32)/255; o[y:y+h]=(o[y:y+h]*(1-a)+s[...,:3]*a).astype(np.uint8)
    return o
