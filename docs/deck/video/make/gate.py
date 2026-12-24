# wind/hiss clean-up: spectral gate with the noise learned from a quiet stretch of the same clip
import numpy as np,wave,scipy.signal as ss,json
sr=48000
def rd(c):
    w=wave.open(f'a48/{c}.wav'); return np.frombuffer(w.readframes(w.getnframes()),np.int16)/32768
def clean(c,noise,floor=0.10,hp=120):
    x=rd(c); x=ss.sosfiltfilt(ss.butter(4,hp,'hp',fs=sr,output='sos'),x)
    f,t,Z=ss.stft(x,sr,nperseg=2048,noverlap=1536); M=np.abs(Z)
    sel=np.zeros(len(t),bool)
    for a,b in noise: sel|=(t>=a)&(t<=b)
    N=np.sqrt((M[:,sel]**2).mean(1)); 
    snr=(M/(N[:,None]*1.0+1e-9))**2
    G=np.clip(1-2.6/np.maximum(snr,1e-6),0,1)**.5
    G=ss.medfilt2d(G.astype(np.float32),(5,3)); G=np.maximum(G,floor); k=np.ones((3,3))/9; G=ss.convolve2d(G,k,'same','symm')
    _,y=ss.istft(Z*G,sr,nperseg=2048,noverlap=1536); return y[:len(x)]
NO={'0851':[(2.6,3.3),(6.5,7.2)],'0854':[(0.05,.45),(2.6,2.85)],'0857':[(1.5,2.0),(3.4,4.1),(5.6,7.8)],'0859':[(11.8,12.8),(24.6,26.5)],'0861':[(.2,1.4),(2.7,3.2)],'0863':[(1.8,2.9),(3.8,5.0),(6.6,7.8)],'0868':[(.7,1.6),(5.2,6.9),(8.6,9.4)],'0869':[(7.9,9.0),(10.7,11.6)]}
def save(p,y): 
    w=wave.open(p,'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(y,-1,1)*32767).astype(np.int16).tobytes()); w.close()
if __name__=='__main__':
    for c,n in NO.items():
        y=(clean(c,n,floor=.35,hp=100) if c=='0854' else clean(c,n)) if n else rd(c); save(f'lines/{c}.wav',y)
        x=rd(c)
        if n: 
            q=lambda z:20*np.log10(np.concatenate([z[int(a*sr):int(b*sr)] for a,b in n]).std()+1e-9); print(c,'noise before',round(q(x),1),'after',round(q(y),1))
