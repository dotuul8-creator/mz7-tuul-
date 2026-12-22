import json,os,shutil,sys
src,dst=sys.argv[1],sys.argv[2]
shutil.rmtree(dst,ignore_errors=True); shutil.copytree(src,dst)
s=open(os.path.join(src,'..','source','data.js')).read(); d=json.loads(s[len('const DATA='):].rstrip().rstrip(';'))
paths=[f['path'] for f in d['general']]
for u in d['units']: paths+= [f['path'] for f in u['res'] if f.get('rar')]
for l in d['lessons']:
    if l.get('planRar'): paths.append(l['plan'])
n=0
for p in paths:
    fp=os.path.join(dst,p)
    if os.path.exists(fp): os.remove(fp); n+=1
for root,dirs,files in os.walk(os.path.join(dst,'files'),topdown=False):
    if not os.listdir(root): os.rmdir(root)
c=open(os.path.join(dst,'config.js')).read().replace('window.MTK_LOCAL_FILES = true;','window.MTK_LOCAL_FILES = false;')
open(os.path.join(dst,'config.js'),'w').write(c); print('removed',n)
