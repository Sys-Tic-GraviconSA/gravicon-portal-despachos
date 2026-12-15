import glob,os
from PIL import Image
S=os.path.dirname(os.path.abspath(__file__));D=os.path.expanduser('~/Documentos/gravicon/apps/portal-despachos/docs/manuales-portal/fuente/img/')
k=2560/1440
def cerca(d,n): return min(glob.glob(f'{S}/{d}/*.jpg'),key=lambda f:abs(int(f[-9:-4])-n))
def r(o,src,c=(0,0,1440,810),w=1700):
    m=Image.open(src).crop([int(x*k) for x in c]);m=m.resize((min(w,m.width),round(m.height*min(w,m.width)/m.width)),Image.LANCZOS);m.save(D+o+'.jpg',quality=88)
fi=lambda n:cerca('fi',n);fc=lambda n:cerca('fc',n);F=(430,60,1010,750)
r('i-usuarios',fi(700),(0,0,1440,620));r('i-cliente',fi(1224),F);r('i-clave',fi(1434),(425,250,1015,555));r('i-admin',fi(1944),F)
r('i-acciones',fi(2544),(250,60,1440,620));r('i-accesos',fi(3060),(250,0,1440,640));r('i-resumen',fi(3360));r('i-filtro',fi(3620),(250,0,1440,500))
r('i-remision',fi(4380));r('i-programado',fi(4790),(0,0,1440,620))
r('c-login',fc(521));r('c-clave',fc(1001),(790,60,1330,660));r('c-terminos',fc(1241),(270,20,1170,800));r('c-resumen',fc(1580));r('c-graficas',fc(1901))
r('c-remision',fc(2460));r('c-columnas',fc(2621),(250,0,1440,730));r('c-programado',fc(2870),(0,0,1440,620));r('c-menu',fc(3715),(0,490,640,810));r('z-form',S+'/z/z2.jpg')
