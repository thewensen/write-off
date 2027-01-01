import * as THREE from 'three'

/**
 * Soft shadow edges without grain. three.js turns five looks at the shadow picture by a different angle in every pixel, which
 * shows up as a dotted edge. Nine fixed looks with the weights of a smooth bell (Castaño's 5 by 5 filter) cost little more and leave none.
 *
 * The sun is a disc, so a shadow is sharp where a thing touches the ground and softer the further away that thing is. With a radius over 2
 * the distance is estimated first: how much of the neighbourhood is still in shade for a point lifted 1.2 m, and 5 m, towards the sun?
 */
/** Half the width of the ground that gets shadows, metres, and how deep the sun's box is. */
export const REACH = 46, NEAR = 60, FAR = 340
const from = /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5[\s\S]*?\) \* 0\.2;/, old = THREE.ShaderChunk.shadowmap_pars_fragment
export const calm = from.test(old)
THREE.ShaderChunk.shadowmap_pars_fragment = old.replace('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', '').replace(from, /* glsl */ `
  {
    float metre = shadowMapSize.x / ${(2 * REACH).toFixed(1)}, wide = max(1.0, shadowRadius * 0.52);
    // A sloping surface is nearer the sun on one side: every look follows its slope, or wide edges would leave stripes on flat ground.
    vec2 slope = vec2(0.0); { float det = alongX.x * alongY.y - alongX.y * alongY.x; if (abs(det) > 1e-14) slope = clamp(vec2(alongY.y * alongX.z - alongX.y * alongY.z, alongX.x * alongY.z - alongY.x * alongX.z) / det, -1.2, 1.2); }
    if (shadowRadius > 2.0) {
      float lift = ${(1 / (FAR - NEAR)).toFixed(7)}; vec3 dark = vec3(0.0);
      for (int i = 0; i < 5; i++) {
        vec2 off = vogelDiskSample(i, 5, 0.6) * 0.34 * metre * texelSize; vec3 at = vec3(shadowCoord.xy + off, shadowCoord.z + dot(slope, off));
        dark += 1.0 - vec3(texture(shadowMap, at), texture(shadowMap, at - vec3(0.0, 0.0, 1.2 * lift)), texture(shadowMap, at - vec3(0.0, 0.0, 5.0 * lift)));
      }
      float away = (0.3 * dark.x + 2.4 * dark.y + 7.0 * dark.z) / max(dark.x, 0.2);
      wide = clamp(away * 0.036 * metre / 2.5, 1.0, 5.0);
    }
    vec2 uv = shadowCoord.xy * shadowMapSize / wide, base = floor(uv + 0.5), st = uv + 0.5 - base; base -= 0.5;
    vec3 uw = vec3(4.0 - 3.0 * st.x, 7.0, 1.0 + 3.0 * st.x), vw = vec3(4.0 - 3.0 * st.y, 7.0, 1.0 + 3.0 * st.y);
    vec3 u = vec3((3.0 - 2.0 * st.x) / uw.x - 2.0, (3.0 + st.x) / uw.y, st.x / uw.z + 2.0), v = vec3((3.0 - 2.0 * st.y) / vw.x - 2.0, (3.0 + st.y) / vw.y, st.y / vw.z + 2.0);
    vec2 unit = wide * texelSize; float sum = 0.0;
    for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) { vec2 at = (base + vec2(u[x], v[y])) * unit; sum += uw[x] * vw[y] * texture(shadowMap, vec3(at, shadowCoord.z + dot(slope, at - shadowCoord.xy))); }
    vec2 rim = abs(shadowCoord.xy * 2.0 - 1.0);
    shadow = mix(sum / 144.0, 1.0, smoothstep(0.86, 0.99, max(rim.x, rim.y))); // far off they fade away instead of ending at a line
  }`).replace(/(float getShadow\( sampler2DShadow[^{]*\{)/, '$1\n vec3 alongX = dFdx(shadowCoord.xyz), alongY = dFdy(shadowCoord.xyz);')
