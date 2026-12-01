// Top of the water seen from above: mostly see-through when looking down,
// a rippling mirror of the room and lamp at shallow angles.
// Premultiplied alpha. Expects noise.glsl, water.glsl and room.glsl prepended.

uniform float uTime;
uniform float uRippleStrength;

varying vec3 vWorldPos;

void main() {
	vec2 p = vWorldPos.xz;

	// Two octaves of drifting slopes stand in for a ripple normal map.
	vec2 slope =
		vec2( snoise( vec3( p * 0.9, uTime * 0.25 ) ), snoise( vec3( p * 0.9 + 19.1, uTime * 0.25 ) ) ) * 0.7 +
		vec2( snoise( vec3( p * 3.1, uTime * 0.6 ) ), snoise( vec3( p * 3.1 + 7.3, uTime * 0.6 ) ) ) * 0.3;
	vec3 n = normalize( vec3( slope.x * uRippleStrength, 1.0, slope.y * uRippleStrength ) );

	vec3 v = normalize( cameraPosition - vWorldPos );
	float fresnel = fresnelSchlick( dot( n, v ), 0.02 );
	vec3 reflection = roomReflection( reflect( -v, n ) );

	float alpha = clamp( 0.06 + fresnel, 0.0, 1.0 );
	gl_FragColor = vec4( uWaterColor * 0.06 + reflection * fresnel, alpha );

	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
