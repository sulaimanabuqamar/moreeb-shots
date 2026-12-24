import numpy as np,wave,scipy.signal as ss,subprocess,sys
from cut import *
sr=48000; N=int(TOTAL*sr)
def rd(p):
    w=wave.open(p); return np.frombuffer(w.readframes(w.getnframes()),np.int16)/32768
def act(y): # level of the loud part
    n=2400; e=np.array([y[i:i+n].std() for i in range(0,max(1,len(y)-n),n//2)]); return np.sqrt((np.sort(e)[-max(1,len(e)//2):]**2).mean())
def fade(y,a=.03,b=.08):
    y=y.copy(); n=int(a*sr); m=int(b*sr); y[:n]*=np.linspace(0,1,n); y[-m:]*=np.linspace(1,0,m); return y
voice=np.zeros(N); C={}
eq=ss.butter(2,[180,9000],'bp',fs=sr,output='sos')
for v in V:
    t,c,a,b,caps,g=v; x=C.setdefault(c,rd(f'lines/{c}.wav')); p=0.06
    y=x[int((a-p)*sr):int((b+.10)*sr)]
    if c!='vo': y=ss.sosfilt(eq,y)
    y=y*(10**((-19.5+g)/20)/act(y)); y=np.tanh(y*1.4)/1.4; y=fade(y); i=int((t-p)*sr); voice[i:i+len(y)]+=y[:N-i]
amb=np.zeros(N)  # the car's own sound as she drives past, from the same clip
hp=ss.butter(3,160,'hp',fs=sr,output='sos'); car=ss.sosfilt(hp,rd('a48/0859.wav'))[int(27.9*sr):int(30.4*sr)]; car=car/car.std()
def engine(t,n,env,lev):
    x=np.concatenate([car,car[::-1]])[:int(n*sr)]; y=fade(x*np.interp(np.arange(len(x))/sr,*env)*10**(lev/20),.15,.25); i=int(t*sr); amb[i:i+len(y)]+=y[:N-i]
engine(T[7]+1.1,1.15,([0,1.1],[.2,.8]),-28); engine(T[8]+.7,1.0,([0,.9],[.1,.5]),-29); engine(T[9]-.1,2.3,([0,1.2,2.3],[.3,1,.5]),-22)
def shutter(t):
    n=int(.16*sr); k=np.arange(n)/sr; r=np.random.default_rng(int(t*100)).normal(size=n); y=r*(np.exp(-k*170)+.8*np.exp(-np.maximum(0,k-.065)*150)*(k>.065)); y=ss.sosfilt(ss.butter(2,[1200,7500],'bp',fs=sr,output='sos'),y); return y/np.abs(y).max()*.20
fx=np.zeros(N)
for t in (T[8]+.3,T[8]+.9): 
    y=shutter(t); i=int(t*sr); fx[i:i+len(y)]+=y
def tick(t,f,v,d=.05):
    n=int(d*4*sr); k=np.arange(n)/sr; y=np.sin(2*np.pi*f*k)*np.exp(-k/d)*v; j=int(t*sr); fx[j:j+n]+=y
for t in PAY['clicks']: tick(t,1500,.07,.008)
tick(PAY['done'],1046,.05,.09); tick(PAY['done']+.10,1568,.05,.12)
# quiet chord pad, made here (as in audio.py)
k=np.arange(N)/sr; pad=np.zeros(N); ch=[(146.83,220,293.66,369.99),(123.47,185,246.94,293.66),(130.81,196,261.63,329.63),(110,164.81,220,277.18)]
for q in range(int(TOTAL/4)+1):
    e=np.clip((k-4*q+.6)/1.2,0,1)*np.clip((4*q+4.6-k)/1.2,0,1)
    if e.max()>0: pad+=e*sum(np.sin(2*np.pi*f*k)+.35*np.sin(2*np.pi*2*f*k+.7) for f in ch[q%4])
pad=ss.sosfilt(ss.butter(2,1400,'lp',fs=sr,output='sos'),pad); pad*=10**(-31/20)/pad.std(); pad*=np.clip(k/1.5,0,1)*np.clip((TOTAL-k)/1.6,0,1)
env=ss.sosfiltfilt(ss.butter(1,3,'lp',fs=sr,output='sos'),(np.abs(voice)>.02).astype(float)); duck=1-.6*np.clip(env*2,0,1)
mix=voice+amb*duck+fx+pad*duck; w=wave.open('mix.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(mix*.8,-1,1)*32767).astype(np.int16).tobytes()); w.close()
w=wave.open('voice.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(voice*.8,-1,1)*32767).astype(np.int16).tobytes()); w.close()
import re   # one fixed gain for the whole track (no pumping), then a limiter
def lufs(p): return float(re.findall(r'I:\s+(-?[\d.]+) LUFS',subprocess.run(['ffmpeg','-hide_banner','-i',p,'-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr)[-1])
subprocess.run(['ffmpeg','-v','error','-y','-i','mix.wav','-af',f'volume={-17.5-lufs("mix.wav")}dB,alimiter=limit=0.8:level=false:latency=1,aresample=48000','-ac','2','-c:a','aac','-b:a','192k','mix.m4a'],check=True)
