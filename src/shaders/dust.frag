// Soft round mote, additive, brighter near the lit surface.
// Expects noise.glsl and water.glsl prepended.

uniform float uDustBrightness;
uniform vec3 uDustColor;

varying float vAlpha;
varying vec3 vWorldPos;

void main() {
	float d = length( gl_PointCoord - 0.5 );
	float soft = smoothstep( 0.5, 0.1, d );
	float light = waterDepthLight( vWorldPos.y );
	float alpha = soft * vAlpha * uDustBrightness * light * ( 1.0 - waterHaze( vWorldPos ) * 0.5 );
	gl_FragColor = vec4( uDustColor * alpha, 1.0 );

	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
