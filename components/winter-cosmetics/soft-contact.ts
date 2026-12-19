/** Analytic shadow, no texture requests/canvas allocations on model changes. */
export const contactVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;
export const contactFragment = /* glsl */ `
  varying vec2 vUv;
  uniform float strength;
  void main() {
    float radial = length(vUv * 2. - 1.);
    float edge = 1. - smoothstep(.18, 1., radial);
    gl_FragColor = vec4(.043, .066, .103, edge * edge * strength);
    #include <colorspace_fragment>
  }
`;
