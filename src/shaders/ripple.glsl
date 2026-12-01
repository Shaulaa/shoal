// Expanding rings from recent taps (glass knocks, food landing on the water).
// Declares uTime; including shaders use it rather than declaring their own.

#define RIPPLE_SLOTS 4

uniform float uTime;
uniform vec4 uRipples[ RIPPLE_SLOTS ]; // xyz: origin, w: start time
uniform vec3 uRippleNormals[ RIPPLE_SLOTS ]; // outward normal of the surface hit

const float RIPPLE_LIFE = 1.4; // seconds
const float RIPPLE_SPEED = 1.1; // units per second
const float RIPPLE_WAVES = 28.0; // ring density

// Signed wave height at p on a surface with outward normal n. `slope` gets
// the radial direction weighted by the wave's derivative, for bending normals.
float rippleWave( vec3 p, vec3 n, out vec3 slope ) {
	float height = 0.0;
	slope = vec3( 0.0 );
	for ( int k = 0; k < RIPPLE_SLOTS; k++ ) {
		vec4 r = uRipples[ k ];
		float age = uTime - r.w;
		if ( age < 0.0 || age > RIPPLE_LIFE ) continue;
		// Only on the face that was hit, not on the walls next to it.
		if ( dot( n, uRippleNormals[ k ] ) < 0.9 ) continue;

		vec3 d = p - r.xyz;
		float dist = length( d );
		float x = dist - age * RIPPLE_SPEED;
		// A packet of rings around the expanding front, fading with age.
		float envelope = exp( -x * x * 18.0 ) * ( 1.0 - age / RIPPLE_LIFE ) * smoothstep( 0.0, 0.08, age );
		height += sin( x * RIPPLE_WAVES ) * envelope;
		slope += ( d / max( dist, 1e-4 ) ) * cos( x * RIPPLE_WAVES ) * envelope;
	}
	return height;
}
