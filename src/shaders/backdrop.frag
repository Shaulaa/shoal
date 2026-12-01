// Backlit film on the outside of the back glass, the classic aquarium
// backdrop. Unlit; the water volume pass hazes it as seen through the tank.
// Expects noise.glsl prepended.

uniform vec3 uBackdropTop;
uniform vec3 uBackdropBottom;

varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
	float clouds = snoise( vec3( vWorldPos.xy * 0.22, 3.7 ) ) * 0.5 + 0.5;
	vec3 color = mix( uBackdropBottom, uBackdropTop, smoothstep( 0.0, 1.0, vUv.y ) );
	gl_FragColor = vec4( color * ( 0.8 + 0.35 * clouds ), 1.0 );

	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
