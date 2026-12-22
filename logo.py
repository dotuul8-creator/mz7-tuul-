from PIL import Image, ImageDraw
im=Image.open('/mnt/user-data/uploads/c40c85ac-Futuristic_Blue_Tech_Emblem_____-2___1_.png').convert('RGBA')
W,H=im.size; print(W,H)
# circle approx center
cx,cy,r=848,463,462
box=(cx-r,cy-r,cx+r,cy+r)
c=im.crop(box)
m=Image.new('L',c.size,0); ImageDraw.Draw(m).ellipse((2,2,c.size[0]-3,c.size[1]-3),fill=255)
c.putalpha(m)
for s,n in [(320,'logo.png'),(192,'logo-192.png'),(64,'favicon.png')]:
    c.resize((s,s),Image.LANCZOS).save('/tmp/build/site/img/'+n,optimize=True)
