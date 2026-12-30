"""Bake the Boréal driver's right hand, curled around a 38 mm rim.

Run with NumPy and SciPy. All sculpt coordinates are millimetres from the
centre of the rim. X is radial out, Y runs up the rim, Z toward the seat.
A single surface joins wrist, metacarpals, digits and webbing. Surface nets
share vertices across all those regions, so the creases survive grazing light.
The left grip uses the same asset with a reflected transform.
"""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates

step = 1.65
origin = np.array([-58, -136, -56], dtype=np.float32)
count = np.ceil(([98, 65, 146] - origin) / step).astype(int)
D = np.full(count, 100, np.float32)
X,Y,Z = np.ogrid[tuple(slice(0, k) for k in count)]
X,Y,Z = [origin[i] + g.astype('f')*step for i,g in enumerate([X,Y,Z])]


def union(a, b, blend):
    return np.minimum(a,b) - np.maximum(blend-np.abs(a-b), 0)**2/(4*blend)


def ellipsoid(at, axes, k, tilt=0, yaw=0, turn=0, target=D):
    radius = max(axes) + k
    lower = np.maximum(0,np.floor((at-origin-radius)/step).astype(int))
    upper = np.minimum(count,np.ceil((at-origin+radius)/step).astype(int)+1)
    sub = tuple(map(slice, lower,upper))
    x,y,z = X[sub[0]]-at[0],Y[:,sub[1]]-at[1],Z[:,:,sub[2]]-at[2]
    for a in (turn, yaw, tilt):
        c,s = np.cos(a),np.sin(a)
        x,y,z = c*x + s*y, -s*x + c*y, z
        x,y,z = z,x,y  # successive rotations around Z, Y, X
    u,v,w = axes
    d = (np.sqrt((x/u)**2+(y/v)**2+(z/w)**2)-1)*min(axes)
    target[sub] = union(target[sub],d,k)


def curve(points, k, target=D):
    # Linear taper along the cortical axis, with rounded joints.
    for p,q in zip(points,points[1:]):
        p,q = np.array(p),np.array(q)
        lower = np.maximum(0,np.floor((np.minimum(p[:3],q[:3])-origin-max(q[3],p[3])-k)/step).astype(int))
        upper = np.minimum(count,np.ceil((np.maximum(p[:3],q[:3])-origin+max(q[3],p[3])+k)/step).astype(int)+1)
        sub = tuple(map(slice, lower,upper))
        x,y,z = X[sub[0]]-p[0],Y[:,sub[1]]-p[1],Z[:,:,sub[2]]-p[2]
        a,b,c,r = q-p
        t = np.clip((x*a+y*b+z*c)/(a*a+b*b+c*c),0,1)
        d = np.sqrt((x-t*a)**2+(y-t*b)**2+(z-t*c)**2)-p[3]-t*r
        target[sub] = union(target[sub],d,k)


# Wrist inclines down toward the seat. The styloid on the little-finger
# side is prominent with the hand pronated. The thumb side stays round.
ellipsoid([19,-87,80],[29,50,22],4,tilt=-.74,turn=.13)
ellipsoid([16,-51,51],[29,43,20],8,tilt=-.80,turn=.12)
ellipsoid([14,-21,35],[29,39,18],10,tilt=-.56,turn=.10)
ellipsoid([12,6,28],[22,35,15],8,tilt=-.39,yaw=.04,turn=.06)
ellipsoid([36,-48,51],[9,14,12],5,tilt=-.36)
ellipsoid([8,-33,33],[21,32,16],8,tilt=-.68,yaw=.2,turn=.22)

# Fingers turn in at the PIP joint and tuck under the rim distally.
knuckles = [(23,32,30,11.2),(32,11,29,11.8),(35,-10,26,10.7),(34,-29,21,9.6)]
for i,(x,y,z,r) in enumerate(knuckles):
    j = np.full_like(D,100)
    high = [1,0,-1,-2][i]
    bend = [35,41,42,38][i]
    curve([(x,y,z,r-.6),(bend,y+high,13-i*1.1,r*.82),(bend-7,y-1,-7,r*.85),
           (22-i*.5,y-2,-22+i*.8,r*.76),(9,y-3,-28+i*.55,r*.71),
           ([-7,-10,-8,-5][i],y-3,-26+i,r*.72)],1.8,j)
    ellipsoid([x,y,z],[r*1.06,r*.86,r*1.08],4,tilt=.14,turn=-.08,target=j)
    # The fan of metacarpals flows into the wrist. Blend only the bases
    # broadly so each proximal phalanx keeps a readable silhouette.
    curve([(x,y,z-1,r),(12+i*5,-6-i*11,34+i*1.5,r+.4),
           (11+i*5,-34-i*5,44+i,r+.4)],5,j)
    D = union(D,j,1.25+np.clip((Z-16)*.21,0,5.3)*np.clip((40-X)/22,0,1))
# Thumb abductor / first web, then the two thumb phalanges.
ellipsoid([-6,-15,29],[15,26,15],10,tilt=-.36,turn=.38,target=D)
thumb = np.full_like(D,100)
curve([(-5,-25,30,14),(-17,-11,24,12.8),(-24,2,19,11.5),
       (-27,13,11,10),(-28,20,1,9.8)],3.3,thumb)
D = union(D,thumb,6)
# The actual leather displaces the soft pads.
rim = np.hypot(np.hypot(179+X,Y)-179,Z)-18.4
D = -union(-D,rim,2.9)

def bump(a):
    return np.exp(-a*a)


# Dorsal tendons, shallow veins and fine flexion folds.
detail = np.zeros((len(X),Y.shape[1],1),'f')
for i,(x,y,z,r) in enumerate(knuckles):
    t = np.clip((y-Y)/(y+60),0,1)
    dx = X - ((1-t)*x + t*(0+10*i)) - np.sin(t*4)*(-2+i)
    detail += (1.03*bump(dx/3.9)-.22*bump((dx+4.5)/3))*np.maximum(np.sin(t*np.pi),0)**.72
vessel = (bump((X-13-.11*Y-2.5*np.sin(.134*Y)-3*np.sin(.063*Y))/1.7)*bump((Y+32)/36) +
          bump((X-25+.32*Y-1.5*np.sin(.127*Y+1.7))/1.2)*bump((Y+31)/31))
dorsal = np.clip((Z+.60*Y-19)/12,0,1)
D -= (detail+.77*vessel)*dorsal
D += (.87*bump((Y+51+2*np.sin(.19*X))/1.2)+.36*bump((Y+47.5+1.5*np.sin(.19*X))/1.4))*dorsal
for i,(x,y,z,r) in enumerate(knuckles):
    for dy in (-2.9,.35,3.3):
        D += .58*bump((Y-y+dy-.09*Z+.013*(Z+3)**2)/1.1)*bump((Z+3)/9)*bump((X-42)/8)
for x,y,z,r in knuckles:
    D -= 1.8*bump((Y-y)/6.7)*bump((Z-z-5)/11)*bump((X-x-2)/8)
    D += 1.42*bump((Y-y-9)/3.4)*bump((Z-z-4)/12)*bump((X-x-2)/10)
# Flex lines over the knuckles and along the thumb saddle.
for x,y,z,r in knuckles:
    for off in (-4,0,4):
        D += .48*bump((X-x+off-2+.046*(Y-y)**2)/1.1)*bump((Y-y)/8)*bump((Z-z-10)/6)
for off in (-2,1.5):
    D += .7*bump((Y+off+.42*(X+20))/1.2)*bump((X+20)/9)*bump((Z-28)/6)
D = gaussian_filter(D,.53)
assert np.isfinite(D).all()

# One vertex per cell straddling the field. Average the twelve edge
# intersections to place it inside that cell. Connect four cells per cut.
sign = D < 0
mask = np.zeros(count,bool)
for offs in np.ndindex(2,2,2):
    mask |= sign != np.roll(sign,[-v for v in offs],axis=(0,1,2))
P = np.argwhere(mask)
assert len(P)<65536 and P.min()>0 and (P.max(axis=0)<count-1).all()
idx = np.full(count,-1,int)
idx[tuple(P.T)] = np.arange(len(P))
delta = np.zeros_like(P,dtype=float)
weight = np.zeros((len(P),1))
triangles = []
for a in range(3):
    i,j,k = np.roll(np.eye(3,dtype=int),-a,axis=0)
    for o in (0,j,k,j+k):
        u,v = D[tuple((P+o).T)],D[tuple((P+o+i).T)]
        cut = (u<0)!=(v<0)
        delta[cut] += o + i*(u[cut]/(u[cut]-v[cut]))[:,None]
        weight[cut] += 1
        if np.isscalar(o):
            faces = np.stack([idx[tuple((P[cut]-s).T)] for s in (0,j,j+k,k)],1)
            reverse = u[cut]>0
            faces[reverse] = faces[reverse,::-1]
            triangles.extend((faces[:,[0,1,2]],faces[:,[0,2,3]]))
xyz = P+delta/weight
indices = np.concatenate(triangles)
assert indices.min() >= 0
positions = xyz*step+origin
normals = np.column_stack([map_coordinates(g,xyz.T,order=1) for g in np.gradient(D)])
normals /= np.maximum(.0001,np.linalg.norm(normals,axis=1)[:,None])

# Soft contact on the inner grip and between adjacent fingers. Wider
# cavity rays also catch the shadow of the watch and rolled cuff.
occlusion = np.zeros(len(xyz))
for dist,amount in [(2,.12),(5,.20),(12,.27)]:
    d = map_coordinates(D,(xyz+normals*(dist/step)).T,order=1,mode='nearest')*1
    occlusion += amount*np.clip(1-d/dist,0,1)
x,y,z = positions.T
wheel = np.hypot(np.hypot(179+x,y)-179,z)-19
occlusion += .54*np.exp(-np.maximum(wheel,0)/7.5)
occlusion += .32*np.clip((-y+.64*z-91)/24,0,1)
red = np.zeros(len(x))
for a,b,c,r in knuckles+[(-28,16,3,12)]:
    red += np.exp(-((x-a)**2+(y-b)**2+(z-c)**2)/(r*1.28)**2)
veins = map_coordinates(np.broadcast_to(vessel,D.shape),(xyz).T,order=1)*np.clip((z+.60*y-19)/12,0,1)
mottle = .03*np.cos(.39*x+.21*y)*np.sin(.41*z-.38*x)+.036*np.sin(.17*x+.22*y-.12*z)*np.cos(.14*y)
color = np.array([201.,151.,115.]) + red[:,None]*[8,-18,-12] + veins[:,None]*[-33,-6,2]
# Faint fine wrinkles over the metacarpophalangeal joints.
for a,b,c,r in knuckles:
    pigment = bump((z-c-8)/7)*bump((y-b)/9)*bump((x-a)/12)
    color *= 1 + (.086*np.sin(1.6*(x-a+.046*(y-b)**2))*pigment)[:,None]
# Occlusion in the clefts on the outside of a closed fist.
for high,low in zip(knuckles,knuckles[1:]):
    cx,cy,cz,_ = np.mean((high,low),axis=0)
    occlusion += .21*bump((y-cy+.19*(x-cx-5))/3.6)*bump((x-cx-6)/9)*bump((z-cz)/15)
color *= np.clip((1-occlusion*.8+mottle)[:,None],0,1.1)

dest = Path(__file__).resolve().parents[1]/'src'/'render'/'grip.bin'
with dest.open('wb') as f:
    f.write(np.array([len(xyz),indices.size],'<u4').tobytes())
    f.write(np.round(positions*100).astype('<i2').tobytes())
    f.write(np.round(normals*127).astype('i1').tobytes())
    f.write(np.clip(np.round(color),0,255).astype('u1').tobytes())
    f.write(indices.astype('<u2').tobytes())
print(dest,len(xyz),'vertices',len(indices),'triangles')
