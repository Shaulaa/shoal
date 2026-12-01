// Back faces of the water box. Wherever no object blocks the view, this is
// the far side of the water: it lays water haze over whatever lies behind the
// tank (backdrop, room) in proportion to how much water the ray crossed.
// Expects noise.glsl and water.glsl to be prepended.

uniform float uTime;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
	vec3 color = uWaterColor * waterDepthLight( vWorldPos.y );
	float alpha = waterHaze( vWorldPos );

	// Underside of the surface seen from below: at these shallow angles water
	// mirrors itself (total internal reflection), a bright rippling sheet.
	if ( vWorldNormal.y > 0.5 ) {
		float ripple = snoise( vec3( vWorldPos.xz * 1.3, uTime * 0.3 ) ) * 0.5 + 0.5;
		color = uWaterColor * ( 1.5 + 0.9 * ripple );
		alpha = max( alpha, 0.9 );
	}

	gl_FragColor = vec4( color, alpha );

	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
