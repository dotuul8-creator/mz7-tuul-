import sys,os
d=sys.argv[1];out=sys.argv[2];code_hash=sys.argv[3]
s=open(os.path.join(d,'shell.html')).read()
css=open(os.path.join(d,'style.css')).read()
js='\n'.join(open(os.path.join(d,f)).read() for f in ['qrcode.js','data.js','app.js']).replace('/*CODEHASH*/',code_hash)
s=s.replace('/*CSS*/',css).replace('/*JS*/',js)
open(os.path.join(out,'index.html'),'w').write(s)
print(len(s))
