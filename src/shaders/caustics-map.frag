// One tile of the caustic pattern, rendered into a small texture every frame
// and sampled by every lit surface (see shaders/caustics.glsl). Both Voronoi
// layers wrap their cells around the tile, so the texture repeats seamlessly.

uniform float uTime;

varying vec2 vUv;

vec2 causticHash( vec2 p ) {
	p = vec2( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ) );
	return fract( sin( p ) * 43758.5453 );
}

// Bright along the borders of drifting Voronoi cells (F2 - F1 near zero):
// the lines where neighbouring "lenses" of the wavy surface overlap.
float causticLayer( vec2 uv, float period, float t, float seed ) {
	vec2 p = uv * period;
	vec2 cell = floor( p );
	vec2 f = fract( p );
	float f1 = 8.0;
	float f2 = 8.0;
	for ( int y = -1; y <= 1; y++ ) {
		for ( int x = -1; x <= 1; x++ ) {
			vec2 o = vec2( float( x ), float( y ) );
			vec2 h = causticHash( mod( cell + o, period ) + seed ); // wrap: the tile repeats
			vec2 r = o + 0.5 + 0.4 * sin( t * ( 0.7 + 0.6 * h ) + 6.2831 * h ) - f;
			float d = dot( r, r );
			if ( d < f1 ) {
				f2 = f1;
				f1 = d;
			} else if ( d < f2 ) {
				f2 = d;
			}
		}
	}
	return 1.0 - smoothstep( 0.0, 0.22, sqrt( f2 ) - sqrt( f1 ) );
}

void main() {
	float a = causticLayer( vUv, 6.0, uTime, 0.0 );
	float b = causticLayer( vUv, 8.0, uTime * 1.21 + 3.0, 17.0 );
	// Two interfering nets: lines from either, hot spots where they cross.
	float c = a * 0.55 + b * 0.45;
	c = c * c * 1.4 + a * b * 1.2;
	gl_FragColor = vec4( c / 2.6, 0.0, 0.0, 1.0 ); // 2.6 is the largest c can get: fits 8 bits
}
