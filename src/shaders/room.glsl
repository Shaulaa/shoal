// A fake room for glass and water reflections: a dim space with a tall window
// behind the viewer and the aquarium lamp overhead. Cheaper than an env map
// and enough to make the glass read as glass when the camera moves.

uniform vec3 uRoomColor;
uniform vec3 uRoomLightColor;
uniform float uReflectionStrength;

vec3 roomReflection( vec3 r ) {
	float elevation = asin( clamp( r.y, -1.0, 1.0 ) );
	float azimuth = atan( r.x, r.z );

	// Darker floor, lighter walls and ceiling.
	vec3 color = uRoomColor * mix( 0.3, 1.0, smoothstep( -0.4, 0.5, r.y ) );

	// Window: a soft glow rather than a crisp rectangle, so it reads as a
	// distant reflection instead of an artifact, with a faint mullion.
	float windowCenter = -0.55;
	float window = smoothstep( 0.4, 0.12, abs( azimuth - windowCenter ) )
		* smoothstep( -0.15, 0.12, elevation )
		* smoothstep( 0.85, 0.45, elevation );
	window *= mix( 0.55, 1.0, smoothstep( 0.01, 0.035, abs( azimuth - windowCenter ) ) );

	// Lamp straight overhead.
	float lamp = smoothstep( 0.9, 0.975, r.y );

	return ( color + uRoomLightColor * ( window * 0.55 + lamp * 1.8 ) ) * uReflectionStrength;
}

// Schlick's approximation; f0 is reflectance looking straight on.
float fresnelSchlick( float cosTheta, float f0 ) {
	return f0 + ( 1.0 - f0 ) * pow( 1.0 - clamp( cosTheta, 0.0, 1.0 ), 5.0 );
}
