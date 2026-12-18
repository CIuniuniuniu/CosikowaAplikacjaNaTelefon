"""Build the neutral Avensis sprite atlas for the idle scene. Requires Pillow."""
from PIL import Image,ImageDraw
import math
from math import sin,cos,pi
def car(im,x,y,s,angle,t,slide=0,tilt=0):
 d=ImageDraw.Draw(im);a=math.radians(angle);c=cos(a);h=sin(a)
 def p(u,v,z):
  u*=.91;v*=1.065
  return (round(x+s*(c*u+h*v)),round(y+s*(.126*(v*c-u*h)-z+u*tilt)))
 def poly(color,*pts):
  d.polygon([p(*v) for v in pts],fill='#'+color)
 def line(color,*pts,w=1):
  d.line([p(*v) for v in pts],fill='#'+color,width=max(1,round(w*s)),joint='curve')
 def quad(color,u,v,w,l,z):
  poly(color,(u,v,z),(u+w,v,z),(u+w,v+l,z),(u,v+l,z))
 def ring(X,Y,Z,r,l=1):
  return [(X+cos(j*pi/12)*r*l,Y,Z+sin(j*pi/12)*r) for j in range(24)]
 def wheel(sign,V):
  # Counter-steer the front wheels as the rear breaks loose.
  b=(-a*.53*slide+a*.08) if V>0 else 0
  def pt(u,r,theta):
   v=r*cos(theta)/1.09
   return(sign*(42+u)+v*sin(b),V+v*cos(b),14+r*sin(theta))
  def disk(u,r,color):
   poly(color,*[pt(u,r,k*pi/13) for k in range(26)])
  disk(-8,15,'07091a')
  for j in range(26):
   q=j*pi/13;e=q+pi/13
   poly('15162a' if 0<j<13 else '070916',pt(-8,15,q),pt(2,15,q),pt(2,15,e),pt(-8,15,e))
  disk(2,15,'090b18');disk(2,11,'8692a8');disk(2,9,'202339')
  for j in range(7):
   q=j*2*pi/7-t*18
   line('d5edf7',pt(2,2,q),pt(2,9,q+.22),w=1.5)
  disk(2,3,'adbacc')
 for j in [-1,1]:
  if abs(angle)<23:
   poly("0b0c1a",(j*31,66,15),(j*44,66,15),(j*44,66,0),(j*31,66,0))
  for v in [-52,53]: wheel(j,v)
 sign=-1 if h>0 else 1
 # Long silver flanks and shoulders
 def side(color,*pts):poly(color,*[(sign*44,v,z) for v,z in pts])
 side('0b1021',(-89,12),(-91,34),(-76,41),(-46,43),(66,39),(84,34),(83,10),(70,8),(63,26),(52,31),(40,25),(35,9),(-34,9),(-40,25),(-52,31),(-65,25),(-70,9))
 side('78869f',(-89,15),(-89,35),(-76,40),(66,38),(83,33),(82,14),(70,13),(65,26),(54,32),(40,28),(34,11),(-34,11),(-40,26),(-51,32),(-64,28),(-71,12))
 side('bfc9dc',(-89,34),(-72,40),(68,38),(81,34),(67,32),(-77,31))
 side('d4e5f1',(-34,12),(34,12),(36,17),(-34,15))
 side('b42a44',(-89,24),(-79,25),(-76,34),(-79,37),(-89,36))
 side('ff5364',(-88,29),(-80,30),(-78,35),(-88,35))
 side('dee9ef',(-89,22),(-72,23),(-75,21),(-89,20))
 side('63748e',(-35,23),(37,23),(34,15),(-34,15))
 side('aebccc',(-35,17),(34,17),(34,14),(-34,14))
 side('effaff',(-35,17),(34,17),(34,16),(-34,16))
 for v in [-34,-4,34]:
  line('454c66',(sign*44,v,36),(sign*44,v-1,15))
 for v in [-28,2]:line('eef8ff',(sign*44,v,31),(sign*44,v+7,31),w=1.7)
 poly('c7d2df',(-44,-89,35),(44,-89,35),(44,-72,40),(44,48,39),(-44,48,39),(-44,-72,40))
 line('f5fbff',(-44,-74,40),(44,-74,40))
 # Low three-box silhouette with a bowed roof and narrow rear quarter pane.
 roof=[(-64,40),(-37,59),(-26,63),(-15,64),(1,64),(12,62),(20,57),(41,40)]
 for (v,z),(v2,z2) in zip(roof,roof[1:]):
  l=43-(z-40)*.39;r=43-(z2-40)*.39
  poly('dbe4ed',(-l,v,z),(l,v,z),(r,v2,z2),(-r,v2,z2))
 for j in [-1,1]:
  if j!=sign:continue
  def pane(col,*pts):poly(col,*[(j*(43-(z-40)*.39),v,z) for v,z in pts])
  pane('b5c3d6',*roof)
  pane('0a1121',(-51,41),(-43,51),(-34,58),(-24,61),(-14,62),(1,62),(11,60),(34,40))
  pane('30455e',(-48,43),(-41,51),(-41,43))
  pane('3d526b',(-39,43),(-39,53),(-32,57),(-23,60),(-14,60),(-14,43))
  pane('253b52',(-10,43),(-10,60),(0,60),(10,58),(29,42))
  pane('506880',(-10,60),(0,60),(-7,43),(-10,43))
  line('f4fcff',(j*43,-50,40),(j*43,37,39))
  for v in [-31,0]:
   line('435269',(j*44,v,32),(j*44,v+7,32),w=2)
   line('f5fcff',(j*44,v,33),(j*44,v+7,33))
 # Both mirrors are visible head-on.
 for j in [-1,1]:
  if j!=sign and abs(angle)>22:continue
  line('171e31',(j*40,27,42),(j*49,24,44),w=3)
  poly('131b30',(j*41,24,43),(j*53,22,44),(j*52,24,49),(j*43,23,49))
  poly('d9e3ed',(j*42,24,46),(j*52,24,46),(j*50,24,49),(j*44,24,49))
  line('ffffff',(j*46,24,46),(j*51,24,46))
 poly('101524',(-42,41,40),(-33,12,61),(-24,10,62),(24,10,62),(33,12,61),(42,41,40))
 poly('293c52',(-39,40,41),(-31,13,60),(31,13,60),(39,40,41))
 poly('455d77',(-33,14,59),(30,14,59),(34,21,54),(-35,21,54))
 poly('60768e',(-30,13,60),(-11,13,60),(-24,37,43),(-35,37,43))
 poly('394f67',(-7,13,60),(0,13,60),(-14,37,43),(-19,37,43))
 line('111827',(-35,38,42),(0,36,43),(30,38,42))
 line('faffff',(-31,8,63),(0,6,64),(31,8,63))
 line('19243a',(0,-24,64),(0,-31,68))
 # Three-part hood, rounded corners and wraparound bumper
 for j in [-1,1]:
  def f(col,*vs):poly(col,*[(j*u,v,z) for u,v,z in vs])
  f('aab9cf',(0,40,41),(43,40,41),(44,76,37),(34,83,35),(0,86,35))
  f('d7e1eb',(0,40,41),(33,40,41),(19,83,36),(0,86,35))
  line('f5fdff',(j*36,42,41),(j*20,81,36))
  f('35435b',(0,86,35),(35,83,35),(44,74,37),(44,77,12),(37,83,8),(0,87,7))
  f('a9b8cb',(0,86,35),(35,83,35),(44,74,37),(44,77,14),(37,83,10),(0,87,9))
  f('77899e',(0,87,13),(36,84,14),(44,77,17),(42,80,11),(36,83,9),(0,87,9))
  f('e9f4fc',(0,86,24),(36,83,24),(44,76,25),(43,79,22),(35,84,21),(0,87,21))
  f('445470',(0,86,35),(19,85,34),(15,86,24),(0,86,24))
  f('0a101e',(0,86,34),(18,85,33),(14,86,25),(0,86,25))
  for z in [27,30,33]:line('e1edf6',(0,87,z-1),(14+(z-27)*.5,86,z))
  f('17233b',(20,85,25),(23,84,34),(27,82,37),(41,74,37),(44,71,36),(42,79,26))
  f('afc5da',(22,85,26),(25,84,34),(28,82,36),(42,74,36),(40,79,27))
  for u,v,r in [(27,84,3),(35,81,4)]:
   poly('566b82',*ring(j*u,v,31,r))
   poly('faffff',*ring(j*u,v,31,r-.8))
   poly('c0e8ff',*ring(j*u,v,31,1))
  line('ffffff',(j*24,84,27),(j*39,79,28))
  f('293548',(26,85,14),(38,82,14),(41,80,20),(30,85,19))
  poly('a7c7da',*ring(35*j,83,17,1.6))
  line('f4faff',(j*26,85,22),(j*38,82,22),(j*43,77,23))
 for z in [27,30,33]:
  w=14+(z-27)*.5
  line("d9e3ed",(-w,86,z),(0,87,z-1),(w,86,z),w=1)
 poly('101423',(-20,87,12),(20,87,12),(20,87,20),(-20,87,20))
 for z in (13,15,17):line('475569',(-19,87,z),(19,87,z))
 poly('f1f7ff',*ring(0,87,34,3.8,1.48));poly('273044',*ring(0,87,34,3,1.45))
 line('e9f4ff',(-4,88,35),(0,88,33),(4,88,35))
 line('e9f4ff',(0,88,36),(0,88,31))
 poly('e8f1fa',(-13,88,15),(13,88,15),(13,88,22),(-13,88,22))
 poly('154694',(-13,88,15),(-10,88,15),(-10,88,22),(-13,88,22))
 for k,letters in enumerate((("111","010","010","010","010"),("111","001","111","100","111"),("111","100","111","001","111"))):
  for j,st in enumerate(letters):
   for i,L in enumerate(st):
    if L=="1":
     u=k*6+i*1.5-8;z=21-j;poly("162943",(u,87,z),(u+1.5,87,z),(u+1.5,87,z-1),(u,87,z-1))

if __name__=='__main__':
 atlas=Image.new('RGBA',(424*9,208*16))
 for i in range(144):
  tile=Image.new('RGBA',(424,208))
  car(tile,212,154,2,(1 if i<72 else -1)*(i%36)*2,(i//36%2)*.023,min(1,i%36/20),(-1 if i<72 else 1)*.035*(i%36)/36)
  a,b,c,d=tile.getbbox()
  assert a>0 and b>0 and c<424 and d<208
  atlas.paste(tile,(424*(i%9),208*(i//9)))
 atlas.save('Android/assets/avensis.png',optimize=True)
