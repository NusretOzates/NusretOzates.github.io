var e=document.querySelectorAll(`[data-vp-studio]`),t=`#version 300 es
    in vec2 a_pos;
    out vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      v_uv.y = 1.0 - v_uv.y;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `,n=`#version 300 es
    precision highp float;

    in vec2 v_uv;
    out vec4 outColor;

    uniform sampler2D u_albedo;
    uniform sampler2D u_normal;
    uniform sampler2D u_depth;
    uniform sampler2D u_segment;

    uniform vec2 u_pointer;     // normalized [-1, 1] x right, y up
    uniform vec2 u_parallax;    // smoothed pointer parallax [-1, 1]
    uniform float u_mode;       // 0=relit, 1=normals, 2=depth, 3=segment
    uniform float u_hover;      // 0..1 active interaction intensity
    uniform float u_time;       // seconds
    uniform float u_reduced;    // 1.0 if prefers-reduced-motion

    vec3 decodeNormal(vec2 uv) {
      vec3 raw = texture(u_normal, uv).rgb * 2.0 - 1.0;
      return normalize(vec3(-raw.r, raw.g, raw.b) + vec3(0.0, 0.0, 1e-4));
    }

    // Perceptually rich scientific twilight-teal-to-warm-gold depth ramp
    vec3 depthRamp(float d) {
      vec3 c0 = vec3(0.039, 0.075, 0.125); // deep obsidian navy
      vec3 c1 = vec3(0.075, 0.290, 0.400); // Aegean teal
      vec3 c2 = vec3(0.145, 0.650, 0.720); // luminous cyan
      vec3 c3 = vec3(0.890, 0.700, 0.400); // warm gold
      vec3 c4 = vec3(0.975, 0.945, 0.875); // warm ivory
      if (d < 0.25) return mix(c0, c1, d * 4.0);
      if (d < 0.55) return mix(c1, c2, (d - 0.25) / 0.30);
      if (d < 0.82) return mix(c2, c3, (d - 0.55) / 0.27);
      return mix(c3, c4, (d - 0.82) / 0.18);
    }

    void main() {
      // Discontinuity-clamped 2.5D depth parallax
      float baseDepth = texture(u_depth, v_uv).r;
      float pxStrength = (1.0 - u_reduced) * 0.018;
      vec2 offset = vec2(u_parallax.x, -u_parallax.y) * (baseDepth - 0.45) * pxStrength;
      vec2 uv = clamp(v_uv - offset, 0.002, 0.998);

      // Guard against silhouette flying-pixel smear by checking depth discontinuity
      float shiftedDepth = texture(u_depth, uv).r;
      if (abs(shiftedDepth - baseDepth) > 0.22) {
        uv = v_uv;
      }

      vec3 albedo = texture(u_albedo, uv).rgb;
      vec3 N = decodeNormal(uv);
      float depth = texture(u_depth, uv).r;
      vec3 seg = texture(u_segment, uv).rgb;

      if (u_mode > 2.5) {
        // Segment mode: crisp semantic map blended lightly with subtle edge shading from normals
        float rim = clamp(1.0 - max(N.z, 0.0), 0.0, 1.0);
        vec3 col = mix(seg, seg * (0.85 + 0.35 * N.z) + vec3(0.08) * rim, 0.22);
        outColor = vec4(col, 1.0);
        return;
      }

      if (u_mode > 1.5) {
        // Depth mode: metric depth heatmap with gentle contour lines
        vec3 dCol = depthRamp(depth);
        float contour = smoothstep(0.04, 0.0, abs(fract(depth * 14.0) - 0.5));
        dCol = mix(dCol, dCol + vec3(0.14), contour * 0.28);
        outColor = vec4(dCol, 1.0);
        return;
      }

      if (u_mode > 0.5) {
        // Normals mode: official RGB visualization + subtle specular glint from live light
        vec3 rawVis = texture(u_normal, uv).rgb;
        vec3 L = normalize(vec3(u_pointer.x * 0.85, u_pointer.y * 0.85, 0.72));
        float spec = pow(max(dot(N, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 28.0);
        outColor = vec4(rawVis + vec3(spec * 0.22), 1.0);
        return;
      }

      // Mode 0: Real-Time 2.5D Studio Softbox Relighting (flattering, highlight-safe)
      vec3 P = vec3(uv.x * 2.0 - 1.0, (1.0 - uv.y) * 2.0 - 1.0, depth * 0.55);

      // Wide studio softbox key light (further Z prevents harsh close-flashlight hotspots)
      vec3 keyPos = vec3(u_pointer.x * 1.25, u_pointer.y * 1.15, 1.45);
      vec3 toKey = keyPos - P;
      float keyDist = length(toKey);
      vec3 L_key = toKey / max(keyDist, 1e-4);
      float atten = 1.0 / (0.85 + 0.24 * keyDist * keyDist);

      // Gentle depth-buffer contact shadow (softened to avoid harsh dark creases)
      float shadow = 1.0;
      vec2 rayStep = vec2(L_key.x, -L_key.y) * 0.011;
      for (int i = 1; i <= 5; i++) {
        vec2 sUv = uv + rayStep * float(i);
        if (sUv.x < 0.0 || sUv.x > 1.0 || sUv.y < 0.0 || sUv.y > 1.0) break;
        float sampleD = texture(u_depth, sUv).r;
        float expectedD = depth + L_key.z * 0.036 * float(i);
        if (sampleD > expectedD + 0.045) {
          shadow -= 0.045;
        }
      }
      shadow = clamp(shadow, 0.78, 1.0);

      // Softbox wrap diffuse (flattering skin rolloff, no harsh black cutoffs)
      float rawNdotL = dot(N, L_key);
      float wrapDiffuse = clamp((rawNdotL + 0.35) / 1.35, 0.0, 1.0);
      wrapDiffuse = pow(wrapDiffuse, 1.15);

      vec3 V = vec3(0.0, 0.0, 1.0);
      vec3 H = normalize(L_key + V);
      float spec = pow(max(dot(N, H), 0.0), 42.0);

      // Subtle cool Aegean teal rim accent opposing the key light
      vec3 L_rim = normalize(vec3(-u_pointer.x * 0.85, 0.38 - u_pointer.y * 0.35, 0.42));
      float rimWrap = max(dot(N, L_rim), 0.0);
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

      vec3 keyColor = vec3(1.00, 0.96, 0.90);   // neutral-warm studio softbox
      vec3 rimColor = vec3(0.20, 0.78, 0.86);   // Aegean teal rim

      // Soft highlight-preserving relit pass (never clips bright skin pixels)
      vec3 lit = albedo * (0.58 + 0.56 * wrapDiffuse * atten * shadow) * mix(vec3(1.0), keyColor, 0.35)
        + keyColor * (spec * atten * shadow * 0.065)
        + rimColor * (rimWrap * fresnel * 0.28);
      // Soft shoulder rolloff so bright cheeks never blow out to pure white
      lit = lit / (1.0 + max(lit - 0.82, 0.0) * 0.55);

      // At rest: stay 92% true to your natural flattering portrait; ramp smoothly on hover
      float relightMix = mix(0.08, 0.62, u_hover);
      vec3 finalCol = mix(albedo, lit, relightMix);

      // Subtle gallery vignette
      float vig = smoothstep(1.48, 0.56, length(v_uv - 0.5) * 1.45);
      finalCol *= mix(0.93, 1.0, vig);

      outColor = vec4(finalCol, 1.0);
    }
  `;function r(e,t,n){let r=e.createShader(t);return r?(e.shaderSource(r,n),e.compileShader(r),e.getShaderParameter(r,e.COMPILE_STATUS)?r:(console.warn(e.getShaderInfoLog(r)),e.deleteShader(r),null)):null}function i(e,t,n,r=!1){return new Promise(i=>{let a=new Image;a.crossOrigin=`anonymous`,a.onload=()=>{let n=e.createTexture();if(!n)return i(null);e.activeTexture(e.TEXTURE0+t),e.bindTexture(e.TEXTURE_2D,n),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,r?e.NEAREST:e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,r?e.NEAREST:e.LINEAR),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,a),i(n)},a.onerror=()=>i(null),a.src=n})}var a=[{name:`Head & Face`,rgb:[34,211,238]},{name:`Shirt`,rgb:[59,130,246]},{name:`Arms`,rgb:[245,158,11]},{name:`Marble Table`,rgb:[16,185,129]},{name:`Bench & Trim`,rgb:[139,92,246]},{name:`Background Wall`,rgb:[0,0,0]}];function o(e,t,n){let r=a[0].name,i=1/0;for(let o of a){let a=e-o.rgb[0],s=t-o.rgb[1],c=n-o.rgb[2],l=a*a+s*s+c*c;l<i&&(i=l,r=o.name)}return r}var s=[`Relit 2.5D`,`3D Surface Normals`,`Metric Depth`,`Semantic Segments`],c=[`/profile.jpeg`,`/assets/nb3/profile-normals.webp`,`/assets/nb3/profile-depth.webp`,`/assets/nb3/profile-segment.webp`];e.forEach(e=>{let a=e.querySelector(`[data-vp-canvas]`),l=e.querySelector(`[data-vp-frame]`),u=e.querySelector(`.vp-fallback`),d=e.querySelector(`[data-vp-readout]`),f=e.querySelector(`[data-vp-part]`),p=e.querySelector(`[data-vp-legend]`),m=e.querySelector(`[data-vp-controls]`),h=Array.from(e.querySelectorAll(`[data-vp-mode]`));if(!a||!l)return;let g=0,_=!1,v=e=>{g=e,m&&m.style.setProperty(`--active-idx`,String(g)),h.forEach((e,t)=>{let n=t===g;e.classList.toggle(`active`,n),e.setAttribute(`aria-selected`,String(n))}),d&&(d.textContent=s[g]),p&&(p.hidden=g!==3),f&&g!==3&&(f.hidden=!0),u&&!_&&(u.src=c[g])};h.forEach(e=>{e.addEventListener(`click`,()=>{v(Number(e.dataset.vpMode??0))})});let y=!1,b=async()=>{if(y)return;y=!0;let s=null,c=new Image;c.crossOrigin=`anonymous`,c.onload=()=>{let e=document.createElement(`canvas`);e.width=200,e.height=200,s=e.getContext(`2d`,{willReadFrequently:!0}),s?.drawImage(c,0,0,200,200)},c.src=`/assets/nb3/profile-segment.webp`;let u=a.getContext(`webgl2`,{alpha:!1,antialias:!1,powerPreference:`high-performance`});if(!u)return;let d=r(u,u.VERTEX_SHADER,t),p=r(u,u.FRAGMENT_SHADER,n);if(!d||!p)return;let m=u.createProgram();if(!m||(u.attachShader(m,d),u.attachShader(m,p),u.linkProgram(m),!u.getProgramParameter(m,u.LINK_STATUS)))return;let h=u.createBuffer();u.bindBuffer(u.ARRAY_BUFFER,h),u.bufferData(u.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),u.STATIC_DRAW);let v=u.getAttribLocation(m,`a_pos`);if(u.enableVertexAttribArray(v),u.vertexAttribPointer(v,2,u.FLOAT,!1,0,0),(await Promise.all([i(u,0,`/profile.jpeg`,!1),i(u,1,`/assets/nb3/profile-normals.webp`,!1),i(u,2,`/assets/nb3/profile-depth.webp`,!1),i(u,3,`/assets/nb3/profile-segment.webp`,!0)])).some(e=>!e))return;u.useProgram(m),u.uniform1i(u.getUniformLocation(m,`u_albedo`),0),u.uniform1i(u.getUniformLocation(m,`u_normal`),1),u.uniform1i(u.getUniformLocation(m,`u_depth`),2),u.uniform1i(u.getUniformLocation(m,`u_segment`),3);let b=u.getUniformLocation(m,`u_pointer`),x=u.getUniformLocation(m,`u_parallax`),S=u.getUniformLocation(m,`u_mode`),C=u.getUniformLocation(m,`u_hover`),w=u.getUniformLocation(m,`u_time`),T=u.getUniformLocation(m,`u_reduced`);_=!0,e.classList.add(`vp-gl-ready`);let E=window.matchMedia(`(prefers-reduced-motion: reduce)`),D=-.32,O=.46,k=D,A=O,j=0,M=0,N=0,P=0,F=!1,I=(e,t)=>{let n=l.getBoundingClientRect(),r=(e-n.left)/n.width*2-1,i=1-(t-n.top)/n.height*2;if(D=Math.max(-1,Math.min(1,r)),O=Math.max(-1,Math.min(1,i)),g===3&&s&&f){let r=Math.max(0,Math.min(199,Math.floor((e-n.left)/n.width*200))),i=Math.max(0,Math.min(199,Math.floor((t-n.top)/n.height*200))),a=s.getImageData(r,i,1,1).data;f.textContent=o(a[0],a[1],a[2]),f.hidden=!1}},L=null,R=!1;l.addEventListener(`pointerenter`,e=>{R=!0,F=!0,N=1,I(e.clientX,e.clientY)}),l.addEventListener(`pointerdown`,e=>{R=!0,F=!0,N=1,I(e.clientX,e.clientY)}),l.addEventListener(`pointermove`,e=>{e.pointerType===`touch`&&!F||(R=!0,F=!0,N=1,I(e.clientX,e.clientY))}),l.addEventListener(`pointerup`,e=>{e.pointerType===`touch`&&(F=!1,N=0)}),l.addEventListener(`pointerleave`,()=>{F=!1,N=0,f&&(f.hidden=!0)});let z=!0;new IntersectionObserver(e=>{z=e[0]?.isIntersecting??!0,z&&L===null&&!R&&(L=performance.now())},{threshold:.2}).observe(l);let B=performance.now(),V=e=>{if(requestAnimationFrame(V),!z)return;let t=(e-B)*.001,n=E.matches;if(!F)if(n)D=-.32,O=.46,N=0;else if(L!==null&&!R&&e-L<2200){let t=(e-L)/2200,n=t<.5?2*t*t:1-(-2*t+2)**2/2;D=-.92+Math.sin(n*Math.PI)*1.55,O=.56-Math.sin(n*Math.PI)*.24,N=Math.sin(t*Math.PI)*.58}else D=-.26+Math.sin(t*.45)*.22,O=.42+Math.cos(t*.35)*.14,N=0;let r=n?1:.1;k+=(D-k)*r,A+=(O-A)*r,P+=(N-P)*.08;let i=F&&!n?D:0,o=F&&!n?O:0;j+=(i-j)*.08,M+=(o-M)*.08,u.viewport(0,0,a.width,a.height),u.uniform2f(b,k,A),u.uniform2f(x,j,M),u.uniform1f(S,g),u.uniform1f(C,P),u.uniform1f(w,t),u.uniform1f(T,+!!n),u.drawArrays(u.TRIANGLES,0,6)};requestAnimationFrame(V)};if(`IntersectionObserver`in window){let t=new IntersectionObserver(e=>{e.some(e=>e.isIntersecting)&&(t.disconnect(),b())},{rootMargin:`40px 0px`});t.observe(e)}else b()});