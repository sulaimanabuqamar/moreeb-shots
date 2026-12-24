import os,subprocess,sys,numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont
from cut import *
SRC=os.environ.get('CLIPS','clips')+'/MVI_%s.MP4'; W,H=1920,1080; FONT=os.environ.get('FONT','archivo.ttf')
CHAR=(38,35,32); STONE=(111,104,96); LINE=(228,218,203); SAND=(233,214,184)
def font(z,w,wd=100):
    f=ImageFont.truetype(FONT,z)
    f.set_variation_by_axes([w,wd]); return f
def frames(c,a,n,speed=1):
    k=int(np.ceil(n*speed))+2
    p=subprocess.Popen(['ffmpeg','-v','error','-ss',f'{a:.3f}','-i',SRC%c,'-frames:v',str(k),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
    F=[]
    for i in range(k):
        b=p.stdout.read(W*H*3)
        if len(b)<W*H*3: break
        F.append(np.frombuffer(b,np.uint8).reshape(H,W,3))
    p.stdout.close(); p.wait(); return [F[min(int(i*speed),len(F)-1)] for i in range(n)]
# the front plate as she drives past the camera: centre by source time (read off the frames), blurred with a soft edge
PL=np.array([(28.0,40,545),(28.125,217,551),(28.25,489,551),(28.375,709,560),(28.5,882,593),(28.625,971,611),(28.75,954,626),(28.875,939,635),(29,903,647),(29.125,837,662),(29.25,736,682),(29.375,614,706),(29.5,381,739),(29.625,137,760),(29.75,-120,780)])
def plate(f,t):
    x=np.interp(t,PL[:,0],PL[:,1]); y=np.interp(t,PL[:,0],PL[:,2]); w,h=(120,42) if t<29.2 else (150,56)
    x0,x1,y0,y1=int(max(0,x-w)),int(min(W,x+w)),int(y-h),int(y+h)
    if x1-x0<10: return f
    f=f.copy(); r=f[y0:y1,x0:x1]; b=cv2.GaussianBlur(r,(0,0),26); m=np.zeros(r.shape[:2],np.float32); cv2.rectangle(m,(int(w*.25) if x0>0 else 0,int(h*.35)),(r.shape[1]-int(w*.25),r.shape[0]-int(h*.35)),1,-1); m=cv2.GaussianBlur(m,(0,0),9)[...,None]
    f[y0:y1,x0:x1]=(r*(1-m)+b*m).astype(np.uint8); return f
def steady(F,box):  # 0851: the light on her face changes colour several times a second: bring every frame to the same balance
    x0,y0,x1,y1=box; M=np.array([f[y0:y1,x0:x1].reshape(-1,3).mean(0) for f in F]); 
    q=M[:,0]/M[:,1]; R=M[q>=np.quantile(q,.6)].mean(0); R=.75*R+.25*M.mean(0); out=[]
    for f,m in zip(F,M):
        g=np.clip(R/m,.6,1.6); lut=np.clip(np.arange(256)[:,None]*g[None],0,255).astype(np.uint8); out.append(cv2.merge([cv2.LUT(f[...,i],lut[:,i]) for i in range(3)]))
    return out
SH=np.zeros((H,W),np.float32); SH[780:]=np.linspace(0,1,300)[:,None]**1.3*0.62   # soft shade under captions
SHM=(255*(1-SH)).astype(np.uint8)[...,None].repeat(3,2)
def shade(f): return cv2.multiply(f,SHM,scale=1/255)
def cap(text,dark):
    f=font(54,650); w=int(f.getlength(text)); im=Image.new('L',(w+60,96),0); ImageDraw.Draw(im).text((30,14),text,font=f,fill=255); a=np.asarray(im)
    return a,cv2.GaussianBlur(a,(0,0),7) if dark else None
CC={}
def paste(f,a,x,y,col,op=1):
    r=f[y:y+a.shape[0],x:x+a.shape[1]]; k=(a.astype(np.float32)/255*op)[...,None]; r[:]=(r*(1-k)+np.array(col,np.float32)*k).astype(np.uint8)
def caption(f,t,white,cx=W/2):
    for v in V:
        end=v[0]+v[3]-v[2]
        for j,(o,tx) in enumerate(v[4]):
            a=v[0]+o; b=v[0]+v[4][j+1][0] if j+1<len(v[4]) else max(end+.18,a+.8)
            nx=min([q[0] for q in V if q[0]>v[0]+.01]+[c for c in T if c>end-.05] or [99]); b=min(b,nx)   # never over the next cut
            if a-.02<=t<b:
                k=(tx,white); 
                if k not in CC: CC[k]=cap(tx,not white)
                m,s=CC[k]; x=int(cx-m.shape[1]/2); y=948
                if s is not None: paste(f,s,x,y+3,(0,0,0),.85)
                paste(f,m,x,y,CHAR if white else (255,255,255)); return f
    return f
def rr(d,b,r,**k): d.rounded_rectangle(b,r,**k)
def ctext(d,cx,y,t,f,col): d.text((cx-f.getlength(t)/2,y),t,font=f,fill=col)
PX,PY,PW,PH=1405,40,470,1000   # one phone, same place and size as in the Catch Check video
def wrap(d,t,f,w):
    L=[];c=''
    for word in t.split():
        if f.getlength((c+' '+word).strip())>w and c: L.append(c); c=word
        else: c=(c+' '+word).strip()
    return L+[c]
import screens,wallet
def tapspot(who,step):
    if step=='apple pay': r=next(m for m in screens.M if 'iframes' in m)['iframes'][0]; return r[1]+r[3]/2,r[2]+r[4]/2
    return screens.mk(step,who)['box']
def phone(t):
    v,who,step,off,sp=[x for x in A if x[0]<=t+.001][-1]
    im=screens.shot(who,screens.mk(step,who)['t']+off+(t-v)*sp)
    if who=='D' and abs(t-PAY['t0'])<4: im=wallet.pay(im,t,**PAY)
    return screens.body(im,[(*tapspot(w,st),(t-q+.12)/.42) for q,w,st in TAP if w==who and q-.12<=t<q+.30])
def put_phone(f,t):
    """returns the frame and how far in the phone is (0 to 1)"""
    for n,a,b,who,steps in P:
        if a<=t<b:
            e=min(1,(t-a)/.32); e=1-(1-e)**3; x=min(1,(b-t)/.24); e=min(e,x*x*(3-2*x)) if not any(abs(b-q[1])<.05 for q in P) else e
            if n==3 or any(abs(a-q[2])<.05 for q in P): e=1   # another phone was already there: swap, don't slide
            im=phone(t); x0=int(PX+(1-e)*(W-PX)); w=min(PW,W-x0)
            if w<4: return f,0
            r=f[PY:PY+PH,x0:x0+w]; m=im[:,:w,3:4].astype(np.float32)/255; r[:]=(r*(1-m)+im[:,:w,:3]*m).astype(np.uint8); return f,e
    return f,0
def shifted(f,dx):
    if not dx: return f
    o=np.hstack([f[:,-dx:],f[:,:-dx][:,::-1] if dx<-200 else f[:,dx-1:-1][:,::-1]]); o[:,W+dx:]=cv2.GaussianBlur(o[:,W+dx-60:],(0,0),18)[:,60:]; return o
def endcard():
    im=Image.new('RGB',(W,H),(255,255,255)); d=ImageDraw.Draw(im); ctext(d,W/2,440,'Moreeb Shots',font(150,800,125),CHAR); return np.asarray(im).copy()
def main(out,only=None):
    N=int(TOTAL*FPS); white=np.full((H,W,3),255,np.uint8)
    if only is None: p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-vf','hqdn3d=2.5:2.5:5:5,scale=out_color_matrix=bt709:out_range=tv','-c:v','libx264','-preset','medium','-crf','24','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',out],stdin=subprocess.PIPE)
    prev=white
    for k,s in enumerate(S):
        i0=round(T[k]*FPS); i1=round(T[k+1]*FPS) if k+1<len(S) else N; n=i1-i0; o=s[4] if s[0]=='clip' else {}
        if only is not None and not any(i0<=j<i1 for j in only): continue
        if s[0]=='clip':
            sp=o.get('speed',1); F=frames(s[1],s[2],1 if o.get('hold') else int(np.ceil(n*sp))+2)
            if s[1]=='0851': F=steady(F,(420,40,720,480))
        else: G=endcard()
        for j in range(n):
            i=i0+j; t=i/FPS; isw=s[0]=='end'
            if only is not None and i not in only: continue
            if isw: f=G if j>=9 else cv2.addWeighted(G,(j+1)/10,prev,1-(j+1)/10,0)
            else:
                if o.get('hold'):   # his last frame, moving in very slowly while the phone is the thing to watch
                    z=1+.035*(j/n); f=cv2.warpAffine(F[0],np.float32([[z,0,-(z-1)*700],[0,z,-(z-1)*420]]),(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
                elif sp!=1: q=j*sp; a=int(q); f=cv2.addWeighted(F[a],1-(q-a),F[min(a+1,len(F)-1)],q-a,0)
                else: f=F[min(j,len(F)-1)]
                if o.get('plate'): f=plate(f,s[2]+j/FPS)
                f=shade(shifted(f,o.get('shift',0)))
            f=f.copy(); e=0
            if not isw: f,e=put_phone(f,t); prev=f.copy()
            on=any(a<=t<b-.24 or (a<=t<b and any(abs(b-q[1])<.05 for q in P)) for _,a,b,_,_ in P)
            f=caption(f,t,isw,702 if on else W/2)
            if t<.6: f=cv2.addWeighted(f,t/.6,white,1-t/.6,0)
            if t>TOTAL-.5: q=min(1,(t-(TOTAL-.5))/.42); f=cv2.addWeighted(white,q,f,1-q,0)
            if only is None: p.stdin.write(f.tobytes())
            else: cv2.imwrite(f'{out}{t:05.2f}.jpg',f[...,::-1],[1,88])
    if only is None: p.stdin.close(); p.wait(); print('frames',N)
if __name__=='__main__':
    if len(sys.argv)>2: main(sys.argv[1],[round(float(x)*FPS) for x in sys.argv[2].split(',')])
    else: main(sys.argv[1])
