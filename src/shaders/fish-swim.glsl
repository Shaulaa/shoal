// Fish swimming, injected into the vertex shader of a MeshStandardMaterial.
//
// A lateral wave travels from head to tail. Its amplitude grows towards the
// back (pow(s, stiffness)), so the head stays steady while the tail sweeps.
// The wag phase is integrated per fish on the CPU (phase += frequency * dt),
// so speeding up or slowing down changes the beat smoothly, without jumps.
//
// Model space: nose at z = +0.5, tail tip at z = -0.5 (see fish/geometry.js).

attribute float aPart; // part id + 0.9 * distance from the fin's attachment
attribute vec2 aSwim; // per instance: x = wag phase (radians), y = wag intensity
attribute vec4 aVariant; // per instance: x = hue shift, y = lightness, z = pattern seed, w = highlight

uniform float uWagAmplitude;
uniform float uWaveNumber;
uniform float uStiffness;
uniform float uPectoralFlap;

varying vec3 vFishLocal; // rest-pose position, so patterns stick to the body
varying float vFishPart;
varying vec4 vFishVariant;

// 0 at the nose, 1 at the tail tip.
float fishAlong( vec3 p ) {
	return clamp( 0.5 - p.z, 0.0, 1.0 );
}

float fishLateral( float s ) {
	float envelope = uWagAmplitude * aSwim.y * pow( max( s, 1e-3 ), uStiffness );
	return envelope * sin( aSwim.x - s * uWaveNumber );
}

// d(lateral)/ds, used to bend normals along with the body.
float fishLateralSlope( float s ) {
	float ss = max( s, 1e-3 );
	float amplitude = uWagAmplitude * aSwim.y;
	float phase = aSwim.x - ss * uWaveNumber;
	return amplitude * (
		uStiffness * pow( ss, uStiffness - 1.0 ) * sin( phase ) -
		uWaveNumber * pow( ss, uStiffness ) * cos( phase )
	);
}

// Rotate a normal about y so it follows the bent centerline. Along the body
// z decreases as s grows, so dx/dz = -dx/ds.
vec3 fishBendNormal( vec3 n, float s ) {
	float angle = atan( -fishLateralSlope( s ) );
	float c = cos( angle );
	float sn = sin( angle );
	return vec3( n.x * c + n.z * sn, n.y, -n.x * sn + n.z * c );
}

vec3 fishSwimPosition( vec3 p, float s ) {
	p.x += fishLateral( s );

	// Pectoral fins paddle in and out, more at their outer edge.
	if ( aPart > 3.99 ) {
		float edge = ( aPart - 4.0 ) / 0.9;
		p.x += sign( p.x ) * edge * uPectoralFlap * sin( aSwim.x * 0.5 + 1.3 );
	}
	return p;
}
