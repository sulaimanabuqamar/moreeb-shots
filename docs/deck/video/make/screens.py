# the filmed app inside the phone: which moment of the recording shows at which moment of the video
import json,cv2,numpy as np,bisect
from PIL import Image,ImageDraw
R='rec/'; PW,PH=470,1000; IW,IH=450,980
F={w:json.load(open(R+w+'.json')) for w in 'DP'}; TS={w:[x['t'] for x in F[w]] for w in 'DP'}
M=json.load(open(R+'marks.json'))
def mk(beat,who=None): return next(m for m in M if m.get('beat','').startswith(beat) and (who is None or m['who']==who))
C={}
def shot(who,t):   # the screen as filmed at time t, with the phone's status strip above it
    i=max(0,bisect.bisect_right(TS[who],t)-1); k=(who,i)
    if k not in C:
        if len(C)>60: C.clear()
        a=cv2.cvtColor(cv2.imread(f"{R}{who}/{F[who][i]['f']}"),cv2.COLOR_BGR2RGB); h=round(a.shape[0]*IW/a.shape[1]); a=cv2.resize(a,(IW,h),interpolation=cv2.INTER_AREA)
        o=np.empty((IH,IW,3),np.uint8); s=IH-h; o[s:]=a; o[:s]=a[s-1::-1][:s] if who=='D' and F[who][i]['t']<mk('book page')['t']-.1 else np.median(a[0],0); C[k]=o
    return C[k]
def frame_mask():
    k=3; m=Image.new('L',(PW*k,PH*k),0); d=ImageDraw.Draw(m); d.rounded_rectangle((0,0,PW*k-1,PH*k-1),72*k,fill=255); out=np.asarray(m.resize((PW,PH),Image.LANCZOS))
    m=Image.new('L',(PW*k,PH*k),0); d=ImageDraw.Draw(m); d.rounded_rectangle((10*k,10*k,(PW-10)*k-1,(PH-10)*k-1),62*k,fill=255); d.rounded_rectangle((170*k,22*k,300*k,56*k),17*k,fill=0); inn=np.asarray(m.resize((PW,PH),Image.LANCZOS)); return out,inn
OUT_,IN_=frame_mask()
def body(im,taps):
    """taps: [(x,y in phone points, age 0..1)]"""
    s=IH-round(806*IW/393)
    if taps:
        im=im.copy()
        for x,y,a in taps:
            c=(int(x*IW/393),int(s+y*IW/393)); r=int(20+16*a); ov=im.copy(); cv2.circle(ov,c,r,(120,112,100),-1,cv2.LINE_AA); q=.42*(1-a)**1.2; im=cv2.addWeighted(ov,q,im,1-q,0)
    p=np.zeros((PH,PW,4),np.uint8); p[...,3]=OUT_; p[...,:3]=18; m=IN_[10:-10,10:-10,None].astype(np.float32)/255
    p[10:-10,10:-10,:3]=(im*m+18*(1-m)).astype(np.uint8); return p
