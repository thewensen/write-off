import * as THREE from 'three'

/**
 * Soft shadow edges without grain. three.js turns five looks at the shadow picture by a different angle in every pixel, which
 * shows up as a dotted edge. Nine fixed looks with the weights of a smooth bell (Castaño's 5 by 5 filter) cost little more and leave none.
 */
const from = /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5[\s\S]*?\) \* 0\.2;/, old = THREE.ShaderChunk.shadowmap_pars_fragment
export const calm = from.test(old)
THREE.ShaderChunk.shadowmap_pars_fragment = old.replace('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', '').replace(from, /* glsl */ `
  {
    float wide = max(1.0, shadowRadius * 0.52); vec2 uv = shadowCoord.xy * shadowMapSize / wide, base = floor(uv + 0.5), st = uv + 0.5 - base; base -= 0.5;
    vec3 uw = vec3(4.0 - 3.0 * st.x, 7.0, 1.0 + 3.0 * st.x), vw = vec3(4.0 - 3.0 * st.y, 7.0, 1.0 + 3.0 * st.y);
    vec3 u = vec3((3.0 - 2.0 * st.x) / uw.x - 2.0, (3.0 + st.x) / uw.y, st.x / uw.z + 2.0), v = vec3((3.0 - 2.0 * st.y) / vw.x - 2.0, (3.0 + st.y) / vw.y, st.y / vw.z + 2.0);
    vec2 unit = wide * texelSize; float sum = 0.0;
    for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) sum += uw[x] * vw[y] * texture(shadowMap, vec3((base + vec2(u[x], v[y])) * unit, shadowCoord.z));
    shadow = sum / 144.0;
  }`)
