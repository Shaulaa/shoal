// Air bubble: clear in the middle, bright silvery rim, a pin-point lamp
// highlight. Premultiplied alpha. Expects noise.glsl and water.glsl.

uniform vec3 uLightDir;
uniform float uBubbleBrightness;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vFade;

void main() {
	vec3 n = normalize( vNormal );
	vec3 v = normalize( cameraPosition - vWorldPos );
	float facing = clamp( dot( n, v ), 0.0, 1.0 );
	float rim = pow( 1.0 - facing, 2.2 );
	float spec = pow( max( dot( reflect( -v, n ), uLightDir ), 0.0 ), 60.0 );

	float alpha = ( 0.05 + rim * 0.55 + spec * 0.9 ) * vFade * ( 1.0 - waterHaze( vWorldPos ) * 0.7 );
	vec3 color = mix( uWaterColor * 2.2, vec3( 0.92, 0.98, 1.0 ), rim ) * uBubbleBrightness + spec;
	gl_FragColor = vec4( color * alpha, alpha );

	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
