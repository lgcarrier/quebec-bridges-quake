// Bumpers, light clusters and trim. Coordinates use the end-cap curve of carBody.
import { sides, Y, Z, series, mix, blend, plate,
  PAINT, GLASS, TRIM, ALLOY, HEAD, TAIL, AMBER, WHITE, RECESS, LENS, SATIN,
  REFLECTOR, BRAKE, BADGE, SHADED, SPORT, TOUR, MARKER, BRUSH } from './vehicleParts.js';

export function fascia(b, spec, geom) {
  const { W, l, near, tall, sedan, pickup, hero, van } = spec;
  const { curve, top, floor } = geom;
  for (const end of sides) {
    const z = l * end, rear = end > 0;
    const high = top(z);
    const face = (x, y, lift = .01) => [x, y, curve(x, z) + end * lift];
    // Give raised panels a folded edge. Project short spans on the same
    // curve, so a straight chord can't cut through the lens at the corners.
    const ribbon = (mat, coords, lift, thickness, backing) => {
      const points = [coords[0]];
      for (let j=1; j<coords.length; j++) {
        const a=coords[j-1], c=coords[j];
        const count=Math.ceil(Math.abs(c[0]-a[0])/(near ? .089 : .212));
        for (let k=1;k<count;k++) points.push(blend(a,c,k/count));
        points.push(c);
      }
      const panel = d => points.map(([x, bottom, upper]) => {
        const depth=typeof d==='function' ? d(x) : d;
        return [face(x,bottom,depth), face(x,upper ?? bottom+thickness,depth)];
      });
      const front = panel(lift);
      b.patch(mat, front, [0,0,end]);
      if (backing===undefined || !near) return;
      const base=panel(backing), dir=Math.sign(points.at(-1)[0]-points[0][0]);
      const edge = mat===PAINT ? SHADED : TRIM;
      for (const side of sides) {
        const idx=side<0?0:front.length-1, h=side<0?0:1;
        b.patch(edge,[base[idx],front[idx]],[side*dir,0,0]);
        b.patch(edge,front.map((row,j)=>[base[j][h],row[h]]),[0,side,0]);
      }
    };
    const band = (mat, w, y, h, lift, taper = 0, backing) => ribbon(mat, series(near ? 10 : 4, u => {
      const t = u * 2 - 1;
      return [w * t, y + taper * t * t, y + h];
    }), lift, undefined, backing);
    const led = high - (tall ? .19 : .169);
    const lower = floor + .065;
    const bumperDepth = x => {
      if (!near) return .012;
      const u=x/(W*.892);
      return .052*(1-u**8)-.016*u**12;
    };
    if (rear) {
      const py = led - (tall ? .22 : .164);
      if (near) {
        // Inset plate surround, shadowed pocket and a satin lift handle.
        const pocket = (w, h, depth) => series(8, u => face((2*u-1)*w, py+h, depth));
        b.patch(SHADED,[pocket(.257,-.109,.005),pocket(.293,.092,.006)],Z);
        b.patch(PAINT,[pocket(.303,-.131,.005),pocket(.287,-.117,.02),pocket(.254,-.103,.006)],Z);
        b.patch(SHADED,[pocket(.294,.092,.008),pocket(.287,.107,.038)],Z);
        b.patch(PAINT,[pocket(.287,.107,.038),pocket(.29,.116,.037),pocket(.321,.148,.005)],Z);
        for (const side of sides) {
          const flank = (w, h, lift) => face(side*w,py+h,lift);
          b.patch(PAINT,[[flank(.246,-.107,.005),flank(.292,-.124,.014),flank(.329,-.131,.002)],
            [flank(.292,.104,.009),flank(.297,.113,.033),flank(.326,.148,.002)]],Z);
        }
      }
      plate(b, l + .015, py);
      if (van) {
        // Locking seam and non-slip rear step for the paired cargo doors.
        b.line(TRIM,[face(0,py+.166,.012),face(0,high+.031,.012)],.015);
        b.box(TRIM,[0,lower+.054,l+.062],1.622,.129,.17);
        b.box(BRUSH,[0,lower+.117,l+.059],1.583,.024,.157);
        for(const s of sides) {
          b.box(REFLECTOR,[s*.697,lower+.042,l+.148],.158,.029,.011);
          b.box(BRUSH,face(s*.651,py+.019,.03),.117,.067,.037);
          b.box(TRIM,face(s*.687,py+.019,.05),.026,.083,.024);
        }
        if (near) for(let j=-13;j<=13;j++)
          b.box(TRIM,[j*.049,lower+.128,l+.063],.021,.009,.105);
      }
      band(TRIM, W * .8, lower - .066, .105, .013, .016);
      if (near) {
        const bumper = (h, dx) => series(24,u => {
          const x = 2*u-1;
          return face(x*W*.892,lower+h+.012*x*x,dx*(1-x**8)-.016*x**12);
        });
        b.patch(TRIM,[bumper(-.048,-.147),bumper(-.08,.023)],[0,-1,0]);
        b.patch(TRIM, [bumper(-.08,.023), bumper(.02,.039), bumper(.038,.046)],Z);
        b.patch(SATIN, [bumper(.038,.046),bumper(.052,.052)],Z);
        b.patch(PAINT, [bumper(.052,.052),bumper(.111,.052),bumper(.149,.032)], Z);
        b.patch(PAINT, [bumper(.149,.032), bumper(.168,.001)], Y);
        band(RECESS, W * .703, lower + .171, .005, .013);
        band(TRIM, .254, py+.093, .013, .039, 0, .006);
        band(ALLOY, .254, py+.106, .011, .043);
        // Enamel emblem and the lettering under it.
        if (!van) {
          b.oval(TRIM, [0, led + .047, l + .015], .117, .082, .036);
          for(const side of sides) b.beam(ALLOY, [side*.038, led + .023, l + .036], [0, led + .073, l + .036], .011);
        }
        if (tall && !pickup && !van && !spec.alpine && !spec.sport) b.patch(BADGE, [led - .057, led - .01].map(y => [-.196, .196].map(x => face(x, y, .005))), Z);
        if (!tall) {
          const lip = (h,d) => series(16,k=>face((2*k-1)*W*.819,high+h,d));
          b.patch(PAINT, [lip(-.012,.002),lip(.012,.031),lip(.029,.028),lip(.041,.012),lip(.027,-.113)], Z);
        }
        if (!van && !pickup) for (let i = -3; i <= 3; i++) b.box(RECESS, [.115 * i, floor, l - .006], .024, .104, .132, -.21);
      }
      if (sedan) {
        // A model-specific lighting option. A narrow light blade joins the two rear clusters.
        band(TOUR,W*.437,led+.092,.017,.029,0,-.009);
      }
      if (near) {
        b.box(TRIM,[0,py+.103,l+.038],.052,.024,.024);
        b.cylinder(GLASS,[0,py+.103,l+.049],.008,.007,Z,10);
        for(const side of sides) {
          b.box(WHITE,[.196*side,py+.093,l+.03],.054,.01,.019);
          for(const u of [.331,.541]) b.cylinder(BRUSH,face(side*W*u,lower+.107,.05),.011,.009,Z,12);
        }
      }
      if (spec.sport) {
        band(TRIM,W*.872,led+.075,.081,.031,0,-.009);
        band(TAIL,W*.847,led+.11,.019,.044);
        band(BRAKE,.305,led+.079,.017,.043);
      } else if (spec.alpine) {
        band(BRUSH,W*.623,lower-.048,.115,.071,0,.009);
        band(TRIM,W*.606,lower+.038,.026,.075);
        band(ALLOY,W*.478,led+.127,.014,.019,0,-.006);
        if(near) for(let j=-3;j<=3;j++) b.box(TRIM,[j*.12,lower-.004,l+.079],.063,.053,.014);
      } else if (tall && !pickup && !van) {
        band(TRIM, W*.53, led+.084, .035,.02,0,-.006);
        band(hero ? TAIL : SATIN, W*.531, led+.094, .009,.024);
      }
    } else {
      const length = pickup ? .341 : tall ? .227 : .169;
      band(TRIM, W * .484, led - length-.021, .127+length, .013, .071, -.019);
      band(ALLOY, W * .469, led - length-.013, .112+length, .017, .068,.011);
      band(RECESS, W * .454, led - length, .088+length, .021, .066);
      band(TRIM, W * .853, lower - .04, .14, .015, .034,-.028);
      band(RECESS, W * .56, lower - .014, .093, .02);
      if (near) {
        if (pickup || spec.alpine) {
          for (let i = -4; i<=4; i++) {
            const base=led-length+.066*(i/5)**2;
            b.box(BRUSH,[.092*i,(led+.079+base)/2,-l-.026],.035,led+.079-base,.027);
          }
          for (let j=0;j<3;j++) band(ALLOY,W*.447,led+.038-j*(length+.024)/2,.029,.044,.019,.016);
          for(const x of [-.276,0,.276]) b.box(MARKER,[x,led+.079,-l-.037],.071,.022,.037);
        } else if (spec.sport) {
          band(TRIM, W*.416,led-.219,.278,.035,.026,.018);
          band(HEAD,W*.46,led+.071,.013,.028,0,.015);
        } else if (tall) for (let i = 0; i < 4; i++)
          band(i % 2 ? SATIN : ALLOY, W*.423, led+.051-i*.053, .016, .035, .006,.018);
        else for (let i = -6; i <= 6; i++)
          b.box(SATIN, [i * .061 * W, led-.02, -l - .021], .011, .201 - .001 * i * i, .023);
        band(PAINT, W*.874,lower+.101,.049,.023,.018,-.014);
        band(SATIN, W*.817,lower-.031,.019,.022,.008,.012);
        for (const y of [0,.031,.062]) band(BRUSH,W*.518,lower+y,.009,.027,0,.019);
        // Recess the badge into the grille and echo the chevron on the hatch.
        band(SATIN, .207, led - .008, .016, .041,0,.018);
        b.oval(ALLOY, [0, led, -l-.035], .137,.102,.041);
        b.oval(TRIM, [0, led, -l-.046], .119,.087,.024);
        for (const s of sides) b.beam(ALLOY,[s*.032,led-.019,-l-.057],[0,led+.023,-l-.057],.012);
      } else {
        for (let i=0;i<3;i++) band(SATIN,W*.408,led+.031-i*.069,.015,.026);
      }
    }
    for (const s of sides) {
      const w = W * s;
      if (rear && near) {
        // Even the single-outlet work vehicles have a real pipe at the
        // condensation source. The rolled lip connects to the bumper insert.
        if (van || pickup) {
          if (s<0) {
            b.cylinder(BRUSH,[w*.641,.238,l-.028],.046,.168,Z,16);
            b.cylinder(RECESS,[w*.641,.238,l+.054],.039,.007,Z,16);
          }
        } else {
          const x=w*.641;
          const tip = (r, h, lift) => series(24,u => {
            const a = u*2*Math.PI;
            return face(x+r*Math.cos(a),floor+.025+h*Math.sin(a),lift);
          });
          b.oval(RECESS,face(x,floor+.027,.018),.258,.147,.061);
          b.patch(SATIN,[tip(.101,.06,-.06),tip(.101,.06,.047),tip(.097,.054,.067)],Z);
          b.patch(ALLOY,[tip(.097,.054,.067),tip(.083,.041,.071)],Z);
          b.patch(RECESS,[tip(.083,.041,.071),tip(.078,.039,.014)],Z);
        }
        b.line(RECESS,[face(w*.679,lower+.171,.004),face(w*.676,lower+.196,.004),
          face(w*(pickup || van ? .62:.582),led-(pickup || van ? .165:.037),.003)],.005);
        if (!van && !pickup && !spec.alpine)
          b.line(RECESS,[face(w*.56,led+.126,.004),face(w*.617,led+.151,.002),face(w*.67,high,-.005)],.005);
      }
      if (rear && spec.alpine) {
        // Upright rear corners carry two separate light stacks and an amber
        // blade. The luminous return follows the taper of the quarter panel.
        ribbon(TRIM,[[w*.669,led-.266,led+.154],[w*.899,led-.281,led+.159]],.019,0,-.026);
        ribbon(LENS,[[w*.686,led-.245,led+.144],[w*.896,led-.249,led+.146]],.028);
        ribbon(TAIL,[[w*.837,led-.213,led+.128],[w*.884,led-.215,led+.13]],.034);
        for(const y of [-.199,.099]) ribbon(TAIL,[[w*.707,led+y],[w*.856,led+y]],.035,.031);
        ribbon(AMBER,[[w*.708,led-.068],[w*.81,led-.068]],.036,.054);
        for(const y of [-.131,.008,.044]) ribbon(BRAKE,[[w*.708,led+y],[w*.814,led+y]],.036,.028);
        // Continue the lens around the bumper and up the actual rear post.
        const corner=(t,d)=>[face(w*.896,mix(led-.249,led+.146,t),d),
          ...[.054,.097,.166].map(offset=>{
            const x=s*(geom.width(l-offset)+d-.017);
            return [x,mix(led-.23+offset*.29,led+.137-offset*.11,t),curve(x,l-offset)];
          })];
        const out=[s,0,1];
        b.patch(TRIM,[corner(0,.021),corner(1,.021)],out);
        b.patch(TRIM,[corner(0,-.04),corner(0,.021)],[0,-1,0]);
        b.patch(TRIM,[corner(1,-.04),corner(1,.021)],Y);
        b.patch(LENS,[corner(.044,.025),corner(.947,.025)],out);
        b.patch(TAIL,[corner(.716,.028),corner(.794,.028)],out);
        const post=(a,bottom,upper,d)=>series(near?9:4,k=>{
          const p=geom.glassFace(1,mix(bottom,upper,k),s*a);
          p[2]+=d;
          return p;
        });
        b.patch(TRIM,[post(.932,.019,.958,.006),post(.996,.019,.958,.006)],Z);
        b.patch(TAIL,[post(.948,.055,.919,.01),post(.982,.055,.919,.01)],Z);
        continue;
      }
      if (rear && spec.wagon) {
        // Keep the round lenses inset, even where the outer corner turns.
        ribbon(TRIM,series(8,t=>[w*mix(.391,.896,t),led-.142+t*.016,led+.122+t*.017]),.013,0,-.019);
        for (const u of [.533,.789]) {
          const hoop=(r,offset)=>series(near?20:10,t=>{
            const a=2*Math.PI*t;
            return face(w*u+Math.cos(a)*r,led+.024+Math.sin(a)*r,offset);
          });
          b.patch(BRUSH,[hoop(.093,.014),hoop(.084,.027)],Z);
          b.patch(LENS,[hoop(.084,.027),hoop(.073,.029)],Z);
          b.patch(TAIL,[hoop(.073,.029),hoop(.052,.029)],Z);
          b.patch(BRAKE,[hoop(.052,.029),hoop(.001,.033)],Z);
        }
        b.patch(LENS, [0,1].map(t=>[face(w*.896,led-.052+t*.17,.018),
          [w*.984,led-.028+t*.143,l-.182],[w*.997,led+.069+t*.04,l-.286]]),[s,0,1]);
        ribbon(AMBER,[[w*.449,led-.125],[w*.869,led-.12]],.017,.024);
        ribbon(REFLECTOR,[[w*.582,lower+.074],[w*.835,lower+.077]],x=>bumperDepth(x)+.005,.027,.007);
        continue;
      }
      const vertical=rear && (pickup || van);
      const lo=vertical ? .668 : rear ? (hero ? .25 : .363) : .487;
      const mid=mix(lo,.896,.53), y=led-(vertical ? .165 : .038);
      const u=rear && sedan ? .026 : rear && !tall ? .018 : 0;
      const coords = [[w*lo,y+u+.008,led+.107], [w*mid,y-.014,led+.132], [w*.896,y,led+.148]];
      ribbon(TRIM,coords,.014,0,-.021);
      ribbon(rear ? LENS : GLASS,coords.map(([x,a,h])=>[x,a+.008,h-.009]),.018,0,.012);
      ribbon(rear ? TAIL : HEAD,[[w*(lo+.014),led+.071],[w*mid,led+.092],[w*.896,led+.113]],.022,near ? .015:.022,.017);
      if (rear) {
        ribbon(sedan ? SPORT : TAIL, [[w*(lo+.014),y+u+.017,led+.072],[w*(lo+.041),y+u+.014,y+u+.032],
          [w*mid,y+.003,y+.019],[w*.89,y+.018,y+.032]],.023);
        // Independent light guides leave the turn signal readable under braking.
        const start=Math.max(lo+.055,mid-.042), span=.874-start;
        const indicator=vertical ? led-.089 : led+.008;
        ribbon(AMBER,[[w*start,indicator],[w*.875,indicator+.008]],.022,vertical ? .041 : .021);
        if (!van && near) {
          ribbon(TRIM, [[w*.584,lower+.08],[w*.823,lower+.085]],x=>bumperDepth(x)+.004,.036,.002);
          ribbon(REFLECTOR, [[w*.601,lower+.087],[w*.805,lower+.092]],x=>bumperDepth(x)+.007,.021);
        } else if (!van) {
          ribbon(REFLECTOR,[[w*.6,lower+.087],[w*.805,lower+.092]],.014,.026);
        }
        if (near) {
          for(let i=0;i<6;i++) {
            const a=start+i*span/6, base=led+(vertical ? -.023 : .041)+.002*i;
            ribbon(sedan ? TOUR : BRAKE,[[w*a,base],[w*(a+span*.123),base+.0015]],.022,(vertical ? .096 : .032)+.002*i);
          }
        } else {
          const base=led+(vertical ? -.02 : .042);
          ribbon(sedan ? TOUR : BRAKE,[[w*start,base],[w*.875,base+.01]],.025,vertical ? .091 : .039);
        }
      } else {
        ribbon(AMBER,[[w*.797,led-.007],[w*.896,led+.011]],.023,.042);
        // Mirror the ducts around the lower grille. The louvres stay within
        // the opening even on the shorter bumpers of the hatch and sedan.
        const foot=lower+.124, head=led-.084;
        const duct=[[w*.61,foot,head-.053],[w*.665,foot-.005,head-.025],
          [w*.832,foot+.002,head],[w*.858,foot+.029,head-.011]];
        ribbon(TRIM,duct,.012,0,-.023);
        if(near) {
          ribbon(RECESS,duct.map(([x,a,h])=>[x,a+.017,h-.014]),.014);
          for (const k of [.23,.48,.73]) {
            ribbon(BRUSH,[[w*.644,mix(foot+.007,head-.05,k)],
              [w*.834,mix(foot+.015,head-.018,k)]],.019,.011,.011);
          }
          for (const a of [.569,.714]) {
            // Rings lie on the curved lens instead of pointing straight ahead.
            const ring=(r,depth)=>series(18,k=>face(w*a+r*Math.cos(k*2*Math.PI),led+.023+r*Math.sin(k*2*Math.PI),depth));
            b.patch(SATIN,[ring(.044,.012),ring(.043,.026),ring(.036,.03)],[0,0,end]);
            b.patch(TRIM,[ring(.036,.03),ring(.029,.026)],[0,0,end]);
            b.patch(HEAD,[ring(.029,.026),ring(.014,.031),ring(.0005,.032)],[0,0,end]);
          }
          ribbon(HEAD, [[w*.666,lower+.034],[w*.794,lower+.037]],.019,.015,.013);
        } else {
          ribbon(HEAD,[[w*.54,led-.003],[w*.742,led+.009]],.025,.043);
        }
      }
      if (near) {
        // The return shares the lens edge, then follows actual fender stations.
        const returnPath=(t,depth)=>[face(w*.896,mix(y,led+.148,t),depth),
          ...[.028,.082,.16,.259].map((d,i)=>{
            const station=z-end*d, x=s*(geom.width(station)-.007+depth);
            const q=[.09,.29,.52,.91][i];
            const bottom=mix(y,led+.099,q), upper=mix(led+.148,led+.112,q);
            return [x,mix(bottom,upper,t),curve(x,station)];
          })];
        const out=[s,0,end];
        const shell=[returnPath(0,.015),returnPath(1,.015)];
        b.patch(TRIM,shell,out);
        b.patch(TRIM,[returnPath(0,-.035),shell[0]],[0,-1,0]);
        b.patch(TRIM,[returnPath(1,-.035),shell[1]],Y);
        b.patch(rear ? LENS : GLASS,[returnPath(.057,.018),returnPath(.947,.018)],out);
        const guide=(h,t)=>[face(w*.896,h,.023),...returnPath(t,.021).slice(1)];
        if (rear) b.patch(TAIL,[guide(led+.113,.789),guide(led+.128,.893)],out);
        else b.patch(AMBER,[guide(led+.011,.296),guide(led+.053,.516)],out);
      }
    }
  }
}
