import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sp=Image.open('art/df_spin.png').convert('RGB'); a=np.array(sp).astype(float)/255
mx=a.max(2); mn=a.min(2); d=mx-mn
r,g,b=a[:,:,0],a[:,:,1],a[:,:,2]
mag=(d>0.25)&(g<r-0.15)&(g<b-0.15)   # magenta-ish background
ys,xs=np.where(~mag)
# button = largest non-magenta blob: use rows/cols with many non-mag pixels
H,W=mag.shape; cx=W/2; cy=H/2
col=(~mag).sum(0); row=(~mag).sum(1)
xs=np.where(col>H*0.25)[0]; ys=np.where(row>W*0.15)[0]
x0,x1,y0,y1=xs.min(),xs.max(),ys.min(),ys.max(); cx=(x0+x1)/2; cy=(y0+y1)/2; R=min(x1-x0,y1-y0)/2
print(x0,x1,y0,y1,R)
m=Image.new('L',(W,H),0); ImageDraw.Draw(m).ellipse((cx-R+2,cy-R+2,cx+R-2,cy+R-2),fill=255); m=m.filter(ImageFilter.GaussianBlur(1.5))
im=sp.convert('RGBA'); im.putalpha(m); im=im.crop((int(cx-R),int(cy-R),int(cx+R),int(cy+R))).resize((380,380),Image.LANCZOS)
im.save('public/assets/spin.webp','WEBP',quality=88)
