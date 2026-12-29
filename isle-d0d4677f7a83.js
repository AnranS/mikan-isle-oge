(()=>{var Ee=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=3) in vec3 translation;
layout(location=4) in vec4 rotation;
layout(location=5) in vec3 scale;
uniform mat4 projection;
vec3 rotate(vec3 v) {
    return v + 2.0 * cross(rotation.xyz, cross(rotation.xyz, v) + rotation.w * v);
}
vec3 world() {
    return translation + rotate(position * scale);
}
`,Le=Ee+`
void main() { gl_Position = projection * vec4(world(), 1.0); }
`,Se=`#version 300 es
precision highp float;
void main() {}
`,Ue=Ee+`
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
layout(location=6) in vec4 albedo;
layout(location=7) in vec3 emission;
layout(location=8) in vec2 material;
out vec3 p, n;
out vec2 texcoord;
flat out vec4 base;
flat out vec3 glow;
flat out vec2 surface;
void main() {
    p = world();
    n = rotate(normal / scale);
    texcoord = uv;
    base = albedo;
    glow = emission;
    surface = material;
    gl_Position = projection * vec4(p, 1.0);
}
`,Ie=`#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler2DShadow;
in vec3 p, n;
in vec2 texcoord;
flat in vec4 base;
flat in vec3 glow;
flat in vec2 surface;
out vec4 pixel;
uniform sampler2D pigment;
uniform sampler2DShadow shadowMap;
uniform mat4 lightProjection;
uniform vec3 eye, ambient, sun, sunlight;
uniform vec4 fog;
uniform vec4 lamps[16]; // alternating xyz/range and linear radiance
uniform int lampCount;
uniform float texel;

vec3 encode(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    return mix(12.92*c, 1.055*pow(c, vec3(1.0/2.4))-0.055, greaterThan(c, vec3(0.0031308)));
}
vec3 decode(vec3 c) {
    return mix(c/12.92, pow((c+0.055)/1.055, vec3(2.4)), greaterThan(c,vec3(0.04045)));
}

// The depth texture does a 2x2 bilinear comparison at each tap. Keep this
// projection anchored to the island so orbiting never moves the texel grid.
float visibility(vec3 normal) {
    vec3 q = (lightProjection * vec4(p + 0.019*normal, 1.0)).xyz * 0.5 + 0.5;
    float edge = max(abs(q.x-0.5), abs(q.y-0.5));
    if (edge >= 0.5 || q.z <= 0.0 || q.z >= 1.0) return 1.0;
    q.z -= 0.00045;
    float sum = 0.0;
    for (int y=-1; y<=1; ++y)
        for (int x=-1; x<=1; ++x)
            sum += texture(shadowMap, q + vec3(vec2(x,y) * texel, 0.0));
    return mix(sum/9.0, 1.0, smoothstep(0.45, 0.50, edge));
}

// Lambert + GGX-Smith, F0 = 4%. Fold the Smith factors into the BRDF
// denominator once per pixel for all lights.
vec3 direct(vec3 N, vec3 V, vec3 L, vec3 diffuse, float a2, float gv) {
    float nl = dot(N,L);
    if (nl <= 0.0) return vec3(0.0);
    vec3 halfVector = V + L;
    vec3 H = halfVector * inversesqrt(max(dot(halfVector,halfVector),1e-12));
    float nh = clamp(dot(N,H),0.0,1.0);
    float f = clamp(1.0-dot(V,H),0.0,1.0);
    float fresnel = 0.04 + 0.96 * (f*f)*(f*f)*f;
    float geomL = nl + sqrt(a2 + (1.0-a2)*nl*nl);
    float d = 1.0-nh*nh + nh*nh*a2;
    float spec = fresnel*a2 / max(d*d*gv*geomL, 1e-12);
    return (diffuse + spec) * (nl / 3.14159265);
}

void main() {
    vec4 ink = texture(pigment, texcoord);
    vec3 toEye = eye - p;
    float dist = length(toEye);
    vec3 color;
    if (surface.y > 0.5) {
        color = decode(clamp(base.rgb * encode(ink.rgb) + glow,0.0,1.0));
    } else {
        vec3 diffuse = base.rgb * ink.rgb;
        vec3 N = normalize(n) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 V = toEye / max(dist,1e-6);
        float nv = max(dot(N,V),0.0001);
        float a = max(surface.x*surface.x,1e-6);
        float a2 = a*a;
        float gv = nv + sqrt(a2 + (1.0-a2)*nv*nv);
        color = diffuse * ambient + glow;
        if (dot(N,sun) > 0.0) {
            color += direct(N,V,sun,diffuse,a2,gv) * sunlight * visibility(N);
        }
        for (int i=0; i<8; ++i) {
            if (i >= lampCount) break;
            vec4 lamp = lamps[i*2];
            vec3 dir = lamp.xyz - p;
            float d2 = dot(dir,dir);
            if (d2 < lamp.w*lamp.w) {
                float d = sqrt(d2);
                float falloff = 1.0 - d/lamp.w;
                color += direct(N,V,dir/max(d,1e-6),diffuse,a2,gv)
                       * lamps[i*2+1].rgb * (falloff*falloff);
            }
        }
    }
    color = mix(fog.rgb, color, exp(-fog.a * dist));
    pixel = vec4(encode(color),base.a * ink.a);
}
`;function he(t,e,r){let a=t.createProgram();try{for(let[l,s]of[[t.VERTEX_SHADER,e],[t.FRAGMENT_SHADER,r]]){let u=t.createShader(l);if(t.shaderSource(u,s),t.compileShader(u),!t.getShaderParameter(u,t.COMPILE_STATUS)){let d=t.getShaderInfoLog(u);throw t.deleteShader(u),new Error("WebGL shader: "+d)}t.attachShader(a,u),t.deleteShader(u)}if(t.linkProgram(a),!t.getProgramParameter(a,t.LINK_STATUS))throw new Error("WebGL link: "+t.getProgramInfoLog(a));let f={handle:a};for(let l=0;l<t.getProgramParameter(a,t.ACTIVE_UNIFORMS);++l){let{name:s}=t.getActiveUniform(a,l);f[s.split("[")[0]]=t.getUniformLocation(a,s)}return f}catch(f){throw t.deleteProgram(a),f}}var j=(t,e)=>t[0]*e[0]+t[1]*e[1]+t[2]*e[2],ae=(t,e)=>[t[1]*e[2]-t[2]*e[1],t[2]*e[0]-t[0]*e[2],t[0]*e[1]-t[1]*e[0]],ie=t=>{let e=1/(Math.hypot(...t)||1);return[t[0]*e,t[1]*e,t[2]*e]},K=t=>t<=.04045?t/12.92:((t+.055)/1.055)**2.4;function xe(t,e){let r=ae(e,t);return j(r,r)<1e-9&&(r=ae(Math.abs(t[1])>.99?[0,0,1]:[0,1,0],t)),r=ie(r),[r,ae(t,r)]}function Ce(t,e){let r=ie([t[0]-t[3],t[1]-t[4],t[2]-t[5]]),[a,f]=xe(r,[t[6],t[7],t[8]]),l=1/Math.tan(t[9]/2),s=l/e,u=t[10],d=t[11],v=(d+u)/(u-d),M=2*d*u/(u-d);return new Float32Array([a[0]*s,f[0]*l,r[0]*v,-r[0],a[1]*s,f[1]*l,r[1]*v,-r[1],a[2]*s,f[2]*l,r[2]*v,-r[2],-j(a,t)*s,-j(f,t)*l,M-j(r,t)*v,j(r,t)])}function Ne(t){let[e,r]=xe(t,[0,1,0]),a=17.5;return new Float32Array([e[0]/a,r[0]/a,-t[0]/28,0,e[1]/a,r[1]/a,-t[1]/28,0,e[2]/a,r[2]/a,-t[2]/28,0,0,0,0,1])}function me(t){let e=new Float32Array(24),r=0;for(let a=0;a<3;++a)for(let f of[-1,1]){let l=t[3]+f*t[a],s=t[7]+f*t[a+4],u=t[11]+f*t[a+8],d=1/Math.hypot(l,s,u);e[r++]=l*d,e[r++]=s*d,e[r++]=u*d,e[r++]=(t[15]+f*t[a+12])*d}return e}function pe(t,e,r,a,f){for(let l=0;l<24;l+=4)if(t[l]*e+t[l+1]*r+t[l+2]*a+t[l+3]<-f)return!1;return!0}var ee=20,ge=[[3,0],[4,3],[3,7],[4,10],[3,14],[2,18]];function ye(t){let e=t.getContext("webgl2",{alpha:!1,antialias:!0,depth:!0,stencil:!1,preserveDrawingBuffer:!1});if(!e)throw new Error("This game requires WebGL 2.");let r=he(e,Le,Se),a=he(e,Ue,Ie),f=e.createBuffer(),l=new Map,s=new Map,u=e.getExtension("EXT_texture_filter_anisotropic"),d=u?Math.min(4,e.getParameter(u.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):1,v=globalThis.matchMedia?.("(pointer: coarse)").matches??!1,M=Math.min(e.getParameter(e.MAX_TEXTURE_SIZE),v?1024:1536),A=e.createTexture(),L=e.createFramebuffer(),g=e.TEXTURE_2D;function C(){e.texParameteri(g,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(g,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE)}if(e.bindTexture(g,A),e.texStorage2D(g,1,e.DEPTH_COMPONENT24,M,M),e.texParameteri(g,e.TEXTURE_COMPARE_MODE,e.COMPARE_REF_TO_TEXTURE),e.texParameteri(g,e.TEXTURE_COMPARE_FUNC,e.LEQUAL),e.texParameteri(g,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(g,e.TEXTURE_MAG_FILTER,e.LINEAR),C(),e.bindFramebuffer(e.FRAMEBUFFER,L),e.framebufferTexture2D(e.FRAMEBUFFER,e.DEPTH_ATTACHMENT,g,A,0),e.drawBuffers([e.NONE]),e.readBuffer(e.NONE),e.checkFramebufferStatus(e.FRAMEBUFFER)!==e.FRAMEBUFFER_COMPLETE)throw new Error("WebGL shadow framebuffer is incomplete.");e.bindFramebuffer(e.FRAMEBUFFER,null),e.useProgram(a.handle),e.uniform1i(a.pigment,0),e.uniform1i(a.shadowMap,1),e.uniform1f(a.texel,1.35/M),e.disable(e.CULL_FACE),e.enable(e.DEPTH_TEST),e.depthFunc(e.LEQUAL),e.blendFuncSeparate(e.SRC_ALPHA,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA),e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!1),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.NONE);function _(o){let E=l.get(o);E&&(e.deleteVertexArray(E.vao),e.deleteBuffer(E.vertex),e.deleteBuffer(E.element),l.delete(o)),s.has(o)&&(e.deleteTexture(s.get(o)),s.delete(o))}function G(o,E,b){_(o);let P=e.createVertexArray(),F=e.createBuffer(),w=e.createBuffer();e.bindVertexArray(P),e.bindBuffer(e.ARRAY_BUFFER,F),e.bufferData(e.ARRAY_BUFFER,E,e.STATIC_DRAW);for(let h=0;h<3;++h)e.enableVertexAttribArray(h),e.vertexAttribPointer(h,h===2?2:3,e.FLOAT,!1,32,12*h);for(let h=3;h<9;++h)e.enableVertexAttribArray(h),e.vertexAttribDivisor(h,1);let x=E.length/8<=65535;e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,w),e.bufferData(e.ELEMENT_ARRAY_BUFFER,x?new Uint16Array(b):b,e.STATIC_DRAW),e.bindVertexArray(null);let p=0;for(let h=0;h<E.length;h+=8){let R=E[h],N=E[h+1],I=E[h+2];p=Math.max(p,R*R+N*N+I*I)}l.set(o,{vao:P,vertex:F,element:w,radius:Math.sqrt(p),count:b.length,type:x?e.UNSIGNED_SHORT:e.UNSIGNED_INT})}function k(o,E,b,P){_(o);let F=e.createTexture();e.activeTexture(e.TEXTURE0),e.bindTexture(g,F),e.texImage2D(g,0,e.SRGB8_ALPHA8,E,b,0,e.RGBA,e.UNSIGNED_BYTE,P),C(),e.texParameteri(g,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(g,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),e.generateMipmap(g),d>1&&Math.max(E,b)>128&&e.texParameterf(g,u.TEXTURE_MAX_ANISOTROPY_EXT,d),s.set(o,F)}k(0,1,1,new Uint8Array([255,255,255,255]));let B=new Float32Array(64);function m(o,E,b,P){e.useProgram(a.handle),e.uniformMatrix4fv(a.projection,!1,E),e.uniformMatrix4fv(a.lightProjection,!1,b),e.uniform3f(a.eye,o[0],o[1],o[2]),e.uniform3fv(a.sun,P);let F=(x,p)=>[K(o[x])*p,K(o[x+1])*p,K(o[x+2])*p];e.uniform3fv(a.ambient,F(15,o[18])),e.uniform3fv(a.sunlight,F(22,o[25])),e.uniform4f(a.fog,...F(26,o[30]),o[29]);let w=Math.min(o[31]|0,8);for(let x=0;x<w*8;x+=8)B[x]=o[x+32],B[x+1]=o[x+33],B[x+2]=o[x+34],B[x+3]=o[x+39],B.set(F(x+35,o[x+38]),x+4);e.uniform1i(a.lampCount,w),w&&e.uniform4fv(a.lamps,B),e.activeTexture(e.TEXTURE1),e.bindTexture(g,A),e.activeTexture(e.TEXTURE0)}let c=new Float32Array(0),y=[],n=[],i=[];function T(o,E,b){y.length=n.length=i.length=0;let P=me(E),F=me(b);for(let p=0;p<o.length;p+=24){let h=l.get(o[p]);if(!h)continue;let R=o[p+2],N=o[p+3],I=o[p+4],W=h.radius*Math.max(Math.abs(o[p+9]),Math.abs(o[p+10]),Math.abs(o[p+11]));o[p+23]&&pe(F,R,N,I,W)&&y.push(p),pe(P,R,N,I,W)&&(o[p+22]?i:n).push(p)}y.sort((p,h)=>o[p]-o[h]),n.sort((p,h)=>o[p]-o[h]||o[p+1]-o[h+1]),i.sort((p,h)=>E[3]*(o[h+2]-o[p+2])+E[7]*(o[h+3]-o[p+3])+E[11]*(o[h+4]-o[p+4]));let w=ee*(y.length+n.length+i.length);if(!w)return;c.length<w&&(c=new Float32Array(w*2));let x=0;for(let p of[y,n,i])for(let h of p){for(let R=0;R<10;++R)c[x+R]=o[h+2+R];if(p!==y){let R=o[h+21],N=o[h+19];for(let I=0;I<3;++I){let W=o[h+12+I],de=o[h+16+I];c[x+10+I]=R?W:K(W),c[x+14+I]=(R?de:K(de))*N}c[x+13]=o[h+15],c[x+18]=o[h+20],c[x+19]=R}x+=ee}e.bindBuffer(e.ARRAY_BUFFER,f),e.bufferData(e.ARRAY_BUFFER,c,e.STREAM_DRAW,0,w)}function U(o,E,b){let P=o===y,F=-1;for(let w=0;w<o.length;){let x=b[o[w]],p=b[o[w]+1],h=l.get(x),R=w+1;for(;R<o.length&&b[o[R]]===x&&(P||b[o[R]+1]===p);)++R;!P&&F!==p&&(e.bindTexture(g,s.get(p)||s.get(0)),F=p),e.bindVertexArray(h.vao);for(let N=0;N<ge.length;++N){let[I,W]=ge[N];e.vertexAttribPointer(3+N,I,e.FLOAT,!1,ee*4,((E+w)*ee+W)*4)}e.drawElementsInstanced(e.TRIANGLES,h.count,h.type,0,R-w),w=R}}function X(o,E){let b=e.drawingBufferWidth,P=e.drawingBufferHeight;if(!b||!P||e.isContextLost())return;let F=Ce(o,b/P),w=ie([o[19],o[20],o[21]]),x=Ne(w);T(E,F,x),e.activeTexture(e.TEXTURE1),e.bindTexture(g,null),e.bindFramebuffer(e.FRAMEBUFFER,L),e.viewport(0,0,M,M),e.clear(e.DEPTH_BUFFER_BIT),e.useProgram(r.handle),e.uniformMatrix4fv(r.projection,!1,x),U(y,0,E),e.bindFramebuffer(e.FRAMEBUFFER,null),e.viewport(0,0,b,P),e.clearColor(o[12],o[13],o[14],1),e.clear(e.COLOR_BUFFER_BIT|e.DEPTH_BUFFER_BIT),m(o,F,x,w),U(n,y.length,E),i.length&&(e.enable(e.BLEND),e.depthMask(!1),U(i,y.length+n.length,E),e.depthMask(!0),e.disable(e.BLEND)),e.bindVertexArray(null),e.invalidateFramebuffer(e.FRAMEBUFFER,[e.DEPTH])}function H(){for(let o of l.keys())_(o);for(let o of s.keys())_(o);e.useProgram(null),e.deleteProgram(r.handle),e.deleteProgram(a.handle),e.deleteFramebuffer(L),e.deleteTexture(A),e.deleteBuffer(f),c=new Float32Array(0)}return{mesh:G,texture:k,draw:X,drop:_,dispose:H}}function ve(t,e,r,a){let f=r.firstElementChild,l=matchMedia("(any-pointer: coarse)"),s=new Map,u=new Set,d=new Set,v=0,M=-1/0,A=null,L=!1;t.style.touchAction=r.style.touchAction="none",r.hidden=!0;function g(n,i,T){if(n.has(i)===T)return;T?n.add(i):n.delete(i),(n===d?u:d).has(i)||e.key(i,T?1:0)}let C=new Set([9,16,27,37,38,39,40,65,68,69,72,77,80,82,83,84,87,89,90,61,107,109,112,171,173,187,189]);window.addEventListener("keydown",n=>{a();let i=n.keyCode;if(n.defaultPrevented||n.isComposing||n.altKey||n.target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(n.target.tagName)||(n.metaKey||n.ctrlKey)&&i!==90&&i!==89||!C.has(i)&&!(i>=48&&i<=57)&&!(i>=96&&i<=105)||(n.preventDefault(),n.repeat))return;let T=i===90&&n.shiftKey&&!u.has(16);T&&g(u,16,!0),g(u,i,!0),T&&g(u,16,!1)}),window.addEventListener("keyup",n=>{g(u,n.keyCode,!1),[91,93,224].includes(n.keyCode)&&(g(u,90,!1),g(u,89,!1))});function _(n){n.pointerType==="touch"&&(M=performance.now())}function G(n){let i=t.getBoundingClientRect();if(!i.width||!i.height)return;let T=e.point((n.clientX-i.left)*t.width/i.width,(n.clientY-i.top)*t.height/i.height);t.style.cursor=T?"pointer":""}function k(){t.style.cursor="",e.cancel()}t.addEventListener("contextmenu",n=>n.preventDefault()),t.addEventListener("pointerdown",n=>{if(a(),_(n),!(n.button<0||n.button>2||s.has(n.pointerId))){if(n.preventDefault(),t.setPointerCapture(n.pointerId),s.set(n.pointerId,{x:n.clientX,y:n.clientY,button:n.button}),s.size>1){L=!0,k();return}G(n),e.press(n.button,1)}}),t.addEventListener("pointermove",n=>{let i=s.get(n.pointerId);if(!i){!s.size&&n.pointerType!=="touch"&&G(n);return}if(_(n),!L)G(n);else if(s.size===2&&!(v&2)){let[T,U]=s.values(),X=i===T?U:T,H=Math.hypot(i.x-X.x,i.y-X.y),o=Math.hypot(n.clientX-X.x,n.clientY-X.y);if(Math.min(H,o)>8&&H!==o&&e.scale(o/H),!(v&1)){let E=9.5/Math.max(1,t.getBoundingClientRect().height);e.pan((n.clientX-i.x)*E,(n.clientY-i.y)*E)}}i.x=n.clientX,i.y=n.clientY});function B(n){let i=s.get(n.pointerId);i&&(s.delete(n.pointerId),_(n),!L&&n.type==="pointerup"?(G(n),e.press(i.button,0)):k(),s.size||(L=!1))}for(let n of["pointerup","pointercancel","lostpointercapture"])t.addEventListener(n,B);t.addEventListener("pointerleave",()=>{s.size||k()}),t.addEventListener("wheel",n=>{if(n.ctrlKey||n.metaKey||n.altKey||(n.preventDefault(),!n.deltaY))return;let i=n.deltaMode===1?.135:n.deltaMode===2?.25:.0023;k(),e.scale(Math.exp(Math.max(-.25,Math.min(.25,-n.deltaY*i))))},{passive:!1});function m(n){if(n.pointerId!==A)return;_(n);let i=r.getBoundingClientRect(),T=Math.max(1,(Math.min(i.width,i.height)-f.offsetWidth)/2),U=n.clientX-i.left-i.width/2,X=n.clientY-i.top-i.height/2,H=Math.max(T,Math.hypot(U,X)),o=U/H,E=X/H;f.style.transform=`translate(${o*T}px, ${E*T}px)`;for(let[b,P]of[[87,-E],[83,E],[65,-o],[68,o]])g(d,b,P>(d.has(b)?.25:.4))}function c(){let n=A;A=null,n!==null&&r.hasPointerCapture(n)&&r.releasePointerCapture(n);for(let i of d)g(d,i,!1);f.style.transform="translate(0px, 0px)"}r.addEventListener("pointerdown",n=>{a(),_(n),n.preventDefault(),!(A!==null||n.button!==0||r.hidden)&&(A=n.pointerId,r.setPointerCapture(A),m(n))}),r.addEventListener("pointermove",m);for(let n of["pointerup","pointercancel","lostpointercapture"])r.addEventListener(n,i=>{i.pointerId===A&&c()});function y(){let n=Array.from(s.keys());s.clear();for(let i of n)t.hasPointerCapture(i)&&t.releasePointerCapture(i);L=!1,u.clear(),d.clear(),c(),t.style.cursor="",e.blur()}return window.addEventListener("blur",y),document.addEventListener("visibilitychange",()=>{document.hidden&&y()}),n=>{v=n;let i=l.matches||A!==null||performance.now()-M<15e3,T=!(v&1)||!!(v&2)||!i;T&&A!==null&&c(),r.hidden!==T&&(r.hidden=T)}}var S,z,$,q=!1,Te,te=new Set,se=new Map,ce=new Map,ne=24e3,le=Math.PI*2,Me={click:.075,build:.26,splash:.46,erase:.21,pet:1.72,foot:.16,camera:.22};function Ae(t,e){let r=S.createBuffer(1,Math.ceil(t*ne),ne),a=r.getChannelData(0);for(let f=0;f<a.length;f++)a[f]=e(f/ne);return r}function Be(){let t=0,e=0,r=0,a=0;return Ae(17,f=>{let l=Math.random()*2-1;t+=.055*(l-t),a+=.011*(t-a),e+=.31*(l-e),r+=.62*(l-r);let s=le*f/17,u=.5+.31*Math.sin(s*3)+.19*Math.cos(s*2);return Math.min(1,f*6,(17-f)*6)*((t-a)*(.042+.079*u)+(e-t)*(.005+.021*u)+(r-e)*.014*u*u)})}function De(t){if(se.has(t))return se.get(t);let e=0,r=0,a=0,f=Me[t],l=Ae(f,s=>{let u=Math.random()*2-1;e+=.46*(u-e),r+=.069*(e-r);let d=(A,L,g=.003)=>{let C=s-A;return C<=0?0:Math.min(1,C/g)*Math.exp(-C/L)},v=A=>Math.sin(le*A*s),M=0;switch(t){case"click":M=d(0,.014)*(.084*v(864)+.042*v(1383)+.071*e);break;case"build":M=d(0,.052)*(.16*v(182)+.092*v(301)+.092*e)+d(.038,.033)*(.1*v(257)+.116*r);break;case"splash":M=d(0,.13,.023)*(.24*e+.25*r)+d(.068,.046)*.072*v(238+855*s)+d(.147,.037)*.054*v(348+1024*s);break;case"erase":M=d(0,.074,.029)*(.141*(e-r)+.13*r);break;case"foot":M=d(0,.034,.007)*(.19*r+.04*v(93)+.021*e)+d(.057,.022)*.045*e;break;case"camera":M=(d(0,.014)+.78*d(.088,.018))*(.31*e+.091*v(1170))+d(.013,.025)*(.17*r+.086*v(193));break;case"pet":{let A=Math.min(s/.55,1);a+=le/ne*(466+237*Math.sin(Math.PI*Math.sqrt(A))-148*A+6*v(12));let L=Math.sin(Math.PI*A)**1.4,g=(.55+.45*v(24+.48*s))**2;M=L*(.101*Math.sin(a)+.042*Math.sin(a*2)+.016*Math.sin(a*3)+.025*r)+d(.28,1.27,.26)*g*(.33*r+.087*v(82+v(2)))*Math.min(1,(f-s)*4);break}}return M*Math.min(1,(f-s)*80)});return se.set(t,l),l}function Y(t){if(q=!!t,clearTimeout(Te),!q&&!S)return;if(!S){let r=globalThis.AudioContext||globalThis.webkitAudioContext;if(!r)return;try{S=new r}catch{return}z=S.createGain(),z.gain.value=0;let a=S.createDynamicsCompressor();a.threshold.value=-12,a.knee.value=6,a.ratio.value=10,a.attack.value=.004,a.release.value=.15,z.connect(a).connect(S.destination),$=S.createBufferSource(),$.buffer=Be(),$.loop=!0,$.connect(z),$.start()}let e=S.currentTime;if(z.gain.setTargetAtTime(q?.83:0,e,q?.03:.012),q)S.state!=="running"&&S.resume().catch(()=>{});else{for(let r of te)r.stop(e+.072);ce.clear(),Te=setTimeout(()=>{q||S.suspend().catch(()=>{})},125)}}function be(t){if(!q||!S||!Object.hasOwn(Me,t)||te.size>=8)return;let e=S.currentTime;if(e-(ce.get(t)??-2)<(t==="foot"?.165:t==="pet"?.85:.055))return;ce.set(t,e);let r=S.createBufferSource();r.buffer=De(t),r.playbackRate.value=.95+Math.random()*.1,r.connect(z),r.onended=()=>{r.disconnect(),te.delete(r)},te.add(r),r.start()}var V=t=>document.getElementById(t),D=V("scene"),Z=V("hud"),O=Z.getContext("2d"),oe=V("load"),_e=V("meter"),Fe=V("retry"),we="mikan-isle-oge.save.v1",Re=matchMedia("(any-pointer:coarse)"),re=(t,e)=>{_e.firstElementChild.style.transform="scaleX("+t+")",V("note").textContent=e},fe=()=>new Promise(t=>requestAnimationFrame(()=>requestAnimationFrame(t))),Q=!1;function ue(t){Q=!0,console.error(t),oe.hidden=!1,oe.classList.remove("ready"),_e.hidden=!0,V("note").textContent=String(t).includes("WebGL 2")?"\u8BF7\u4F7F\u7528\u652F\u6301 WebGL 2 \u7684\u6D4F\u89C8\u5668\uFF0C\u6216\u5F00\u542F\u786C\u4EF6\u52A0\u901F\u540E\u91CD\u8BD5\u3002":"\u672A\u80FD\u8F7D\u5165\u5C0F\u5C9B\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u8BD5\u3002",Fe.hidden=!1,Y(!1)}Fe.onclick=()=>location.reload();D.addEventListener("webglcontextlost",t=>{t.preventDefault(),ue(new Error("WebGL 2 context lost"))});D.addEventListener("webglcontextrestored",()=>location.reload());var Pe=new Map,J;function Oe(t){if(J&&t.length===J.length){let e=0;for(;e<t.length&&t[e]===J[e];)e++;if(e===t.length)return}J=t.slice(),O.clearRect(0,0,Z.width,Z.height);for(let e=0;e<t.length;e+=13){let r=t[e],a=t[e+1],f=t[e+2],l=t[e+3],s=t[e+4];O.globalAlpha=t[e+12],r>0?O.drawImage(Pe.get(r),t[e+5],t[e+6],t[e+7],t[e+8],a,f,l,s):(O.fillStyle="rgb("+[9,10,11].map(u=>Math.round(t[e+u]*255)).join(",")+")",r?(O.beginPath(),O.arc(a,f,l,0,Math.PI*2),O.fill()):O.fillRect(a,f,l,s))}O.globalAlpha=1}function ke(t){D.toBlob(e=>{if(!e){t.photo_error();return}let r=document.createElement("a");r.href=URL.createObjectURL(e),r.download="\u6A58\u5B50\u5C9B-"+new Date().toISOString().slice(0,19).replace(/[T:]/g,"-")+".png",document.body.appendChild(r),r.click(),r.remove(),setTimeout(()=>URL.revokeObjectURL(r.href),3e4)},"image/png")}async function Xe(){let t=await fetch("./mikan-9403fc086217.wasm");if(!t.ok)throw Error("WASM "+t.status);if(!t.body)return t.arrayBuffer();let e=[],r=t.body.getReader(),a=0;for(;;){let f=await r.read();if(f.done)break;e.push(f.value),a+=f.value.length;let l=Math.min(1,a/4626655);re(.05+.67*l,"\u6B63\u5728\u9A76\u5411\u5C0F\u5C9B \xB7 "+Math.round(l*100)+"%")}return new Blob(e).arrayBuffer()}async function Ge(){let t,e,r=0,a=!1,f=new TextDecoder,l=[],s=(m,c)=>new Uint8Array(t.memory.buffer,m,c),u=(m,c)=>f.decode(s(m,c)),d=(m,c)=>new Float32Array(t.memory.buffer,m,c),v=await Xe();re(.76,"\u6B63\u5728\u51C6\u5907\u6D77\u5CB8\u2026"),await fe();let M=ye(D),A={mesh(m,c,y,n,i){M.mesh(m,d(c,y),new Uint32Array(t.memory.buffer,n,i))},release(m){M.drop(m)},texture(m,c,y,n,i){let T=s(n,c*y*4);if(!i){M.texture(m,c,y,T);return}let U=document.createElement("canvas");U.width=c,U.height=y,U.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(T),c,y),0,0),Pe.set(m,U)},present(m,c,y,n,i,T){M.draw(d(m,c),d(y,n)),Oe(d(i,T))},effect(m,c){l.push(u(m,c))},panic_log(m,c){console.error(u(m,c))},report(m,c){e=JSON.parse(u(m,c))},save(m,c){try{return c>2e6?0:(localStorage.setItem(we,u(m,c)),1)}catch{return 0}}},{instance:L}=await WebAssembly.instantiate(v,{host:A});t=L.exports;try{let m=localStorage.getItem(we);if(m&&m.length<=2e6){let c=new TextEncoder().encode(m),y=t.prepare_save(c.length);y&&s(y,c.length).set(c)}}catch{}re(.89,"\u6B63\u5728\u5B89\u987F\u5C0F\u732B\u2026"),await fe(),t.start();let g=!0,C=0,_=0,G=()=>{let m=Math.max(1,D.clientWidth),c=Math.max(1,D.clientHeight),y=Re.matches,n=Math.min(devicePixelRatio||1,y?2:1.8,Math.sqrt((y?145e4:285e4)/(m*c)),4096/Math.max(m,c));D.width=Z.width=Math.max(1,Math.round(m*n)),D.height=Z.height=Math.max(1,Math.round(c*n)),t.resize(D.width,D.height,n,+y),O.imageSmoothingQuality="high",J=null,g=!1};window.addEventListener("resize",()=>g=!0),Re.addEventListener("change",()=>g=!0),document.addEventListener("visibilitychange",()=>{C=0,r&4&&Y(!document.hidden)});let k=ve(D,t,V("stick"),()=>{a?r&4&&Y(!0):(a=!0,Y(!0),r&4||Y(!1))});window.mikanState=()=>(t.status(),e);function B(m){if(!Q)try{if(_+=C?Math.min(6,(m-C)*.06):1,C=m,g&&(G(),_=Math.max(1,_)),_>=.9999){let c=Math.floor(_+1e-4);_=Math.max(0,_-c);let y=t.frame(c);y&8&&ke(t),(y^r)&4&&Y(!!(y&4));for(let n of l)be(n);l.length=0,r=y,k(r)}requestAnimationFrame(B)}catch(c){ue(c)}}re(1,"\u6B22\u8FCE\u6765\u5230\u6A58\u5B50\u5C9B"),B(performance.now()),!Q&&(await fe(),!Q&&(oe.classList.add("ready"),setTimeout(()=>{Q||(oe.hidden=!0)},400)))}Ge().catch(ue);})();
