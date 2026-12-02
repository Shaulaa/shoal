// Additive light shaft: soft across, fading with depth, slowly flickering.
// Expects noise.glsl and water.glsl prepended.

uniform float uTime;
uniform float uRayStrength;
uniform vec3 uRayColor;

varying vec2 vUv;
varying vec3 vWorldPos;
varying float vPhase;
varying float vFacing;

void main() {
	float across = 1.0 - abs( vUv.x * 2.0 - 1.0 );
	float core = smoothstep( 0.0, 1.0, across );
	core *= core;
	float fade = pow( 1.0 - vUv.y, 1.6 ) * smoothstep( 0.0, 0.06, vUv.y );
	// Streaks drifting down the shaft as the surface above moves.
	float flicker = 0.65 + 0.35 * snoise( vec3( vUv.x * 3.0 + vPhase, vUv.y * 1.5 - uTime * 0.15, uTime * 0.2 + vPhase ) );

	float intensity = core * fade * flicker * uRayStrength;
	intensity *= smoothstep( 0.35, 0.8, vFacing ); // seen end-on (from above) a billboard is a smudge: hide it
	intensity *= 1.0 - waterHaze( vWorldPos ) * 0.6; // far shafts sink into the water
	gl_FragColor = vec4( uRayColor * intensity, 1.0 );

	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
