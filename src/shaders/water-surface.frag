// Top of the water seen from above: mostly see-through when looking down,
// a rippling mirror of the room and lamp at shallow angles.
// Premultiplied alpha. Expects noise.glsl, water.glsl, room.glsl and
// ripple.glsl (which declares uTime) prepended.

uniform float uRippleStrength;

varying vec3 vWorldPos;

void main() {
	vec2 p = vWorldPos.xz;

	// Two octaves of drifting slopes stand in for a ripple normal map.
	vec2 slope =
		vec2( snoise( vec3( p * 0.9, uTime * 0.25 ) ), snoise( vec3( p * 0.9 + 19.1, uTime * 0.25 ) ) ) * 0.7 +
		vec2( snoise( vec3( p * 3.1, uTime * 0.6 ) ), snoise( vec3( p * 3.1 + 7.3, uTime * 0.6 ) ) ) * 0.3;
	slope *= uRippleStrength;

	// Rings where food just landed.
	vec3 ringSlope;
	float ring = rippleWave( vWorldPos, vec3( 0.0, 1.0, 0.0 ), ringSlope );
	slope += ringSlope.xz * 0.6;

	vec3 n = normalize( vec3( slope.x, 1.0, slope.y ) );

	vec3 v = normalize( cameraPosition - vWorldPos );
	float fresnel = fresnelSchlick( dot( n, v ), 0.02 );
	vec3 reflection = roomReflection( reflect( -v, n ) );

	// Ring crests catch the lamp a little even when seen from straight above.
	float sparkle = max( ring, 0.0 ) * 0.35;
	float alpha = clamp( 0.06 + fresnel + sparkle * 0.5, 0.0, 1.0 );
	gl_FragColor = vec4( uWaterColor * 0.06 + reflection * fresnel + uRoomLightColor * sparkle, alpha );

	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
