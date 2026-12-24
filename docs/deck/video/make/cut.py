# Slide 4 video, filmed version: the edit list, in the order it was filmed. Times in seconds.
# The footage always plays full screen. When the app matters, ONE phone sits on the right, over the footage.
FPS=25; TOTAL=44.0
S=[
 ('clip','0851',2.38,4.36,{}),                          # she phones a friend: no pictures of her car
 ('clip','0854',0.24,2.56,{}),                          # the friend: book a photographer
 ('clip','0854',2.78,0.80,{'hold':1,'mute':1}),         # the clip ends here: its last frame, while the request goes out
 ('clip','0857',0.90,5.08,{'shift':-150}),              # he gets the request, accepts and stands up: cut
 ('clip','0859',16.90,1.20,{'mute':1}),                 # he lifts his phone
 ('clip','0859',6.75,2.20,{}),                          # Wait, wait, go back
 ('clip','0859',22.14,0.84,{}),                         # Ready?
 ('clip','0861',2.95,2.16,{}),                          # Ready! and she is off
 ('clip','0859',24.90,1.60,{'mute':1}),                 # he shoots
 ('clip','0859',28.20,2.20,{'plate':1}),                # her car, close
 ('clip','0863',2.00,5.72,{'shift':-330}),              # That's the one (normal speed)
 ('clip','0868',3.00,9.38,{}),                         # her photo, she buys it, he is at the window
 ('clip','0869',8.00,3.32,{}),                          # he gets paid
 ('end',0),
]
L=lambda s: s[3] if s[0]=='clip' else None   # length in the video
T=[];t=0
for s in S:
    T.append(t); t=round((t+(L(s) or 0))*FPS)/FPS
ENDLEN=TOTAL-T[-1]
def at(i,src): return T[i]+(src-S[i][2])/S[i][4].get('speed',1)
def say(i,a,b,caps): return (at(i,a),S[i][1],a,b,caps,0)
def vo(t,a,b,caps): return (t,'vo',a,b,caps,0)
# only what the actors say: no voice-over
V=[
 say(0,3.42,6.35,[(0,"I drove all this way, and I still don't have"),(1.75,"any pictures of my car.")]),
 say(1,0.34,2.62,[(0,"Just book a photographer on Moreeb Shots.")]),
 say(3,2.15,3.30,[(0,"Oh, a driver needs me?")]),
 say(3,4.15,4.62,[(0,"Accept.")]),
 say(5,6.90,8.90,[(0,"Wait, wait, wait!"),(1.05,"Go back, go back!")]),
 say(6,22.30,22.88,[(0,"Ready?")]),
 say(7,3.42,4.10,[(0,"Ready!")]),
 say(10,5.33,6.28,[(0,"That's the one.")]),
 say(11,3.35,4.85,[(0,"Wow, that's my car!")]),
 say(11,7.15,8.45,[(0,"Paid."),(0.62,"It's mine.")]),
 say(11,10.48,11.52,[(0,"Same time tomorrow?")]),
 say(11,11.55,11.95,[(0,"Yes!")]),
 say(12,9.25,10.65,[(0,"Yes! The money's mine.")]),
]
# the phone on the right: (number, in, out, whose, [(from, what the screen shows)])
P=[
 (1,T[1]+.30,T[3],'Her phone',[(0,'books')]),
 (2,T[3]+.0,T[4]+.95,"His phone",[(0,'accepts')]),
 (3,T[10],T[11],'His phone',[(0,'sends')]),
 (4,T[11],at(11,8.85),'Her phone',[(0,'buys')]),
 (5,T[12],T[13],'His phone',[(0,'paid')]),
]
# her payment, in step with her hands in MVI_0868: double-click, card, face, Paid
PAY=dict(t0=T[11]+2.62,clicks=(T[11]+3.02,T[11]+3.17),scan=T[11]+3.36,done=at(11,6.98),end=at(11,7.62))
# what the phone shows: (video time, whose recording, step in rec/marks.json, seconds after that step, speed; 0 = hold)
A=[
 (T[1]+.30,'D','map',.1,0),(5.50,'D','book page',.5,0),(6.52,'D','finding',.6,0),
 (T[3],'P','jobs empty',.1,0),(8.80,'P','job in',.4,0),(11.22,'P','accepted',.3,0),(11.95,'P','plate',.6,0),
 (T[10],'P','plate',.6,0),(24.10,'P','photos in',.5,0),(26.55,'P','tap send',1.2,0),(27.55,'P','sent',.8,0),
 (T[11],'D','photos',.5,0),(T[11]+.95,'D','count',0,1),(T[11]+1.95,'D','sheet',.35,0),(T[11]+2.10,'D','apple pay shown',.5,0),(PAY['end'],'D','bought view',.6,0),
 (T[12],'P','sale',.6,0),
]
# taps: (video time, whose, step that holds the place of the tap)
TAP=[(5.34,'D','tap book here'),(6.36,'D','tap book now'),(11.04,'P','tap accept'),(11.80,'P','tap job'),(23.92,'P','tap add'),(26.40,'P','tap send'),(T[11]+1.80,'D','tap buy'),(T[11]+2.50,'D','apple pay')]
if __name__=='__main__':
    for s,t in zip(S,T): print(f'{t:6.2f} {L(s) or ENDLEN:5.2f}',s[:3])
    for v in V: print(f'{v[0]:6.2f}-{v[0]+v[3]-v[2]:6.2f}',v[1],v[4])
    for p in P: print(p[0],f'{p[1]:.2f}-{p[2]:.2f} = {p[2]-p[1]:.1f}s',p[3],p[4][0][1])
