// Water volume fog, shared by everything seen through the tank.
//
// The camera sits outside the glass, so classic distance fog would haze the
// glass and grow when the user zooms out. Instead the haze follows how much
// water a view ray actually crosses: the segment of camera → point that lies
// inside the tank's water box.

uniform vec3 uWaterMin;
uniform vec3 uWaterMax;
uniform vec3 uWaterColor;
uniform float uWaterDensity;
uniform float uSurfaceY;
uniform float uDepthDarkening;

// Length of the origin → point segment inside the water box (slab method).
float waterPathLength( vec3 origin, vec3 point ) {
	vec3 toPoint = point - origin;
	float len = length( toPoint );
	vec3 dir = toPoint / max( len, 1e-5 );
	// Nudge zero components so the division below never hits 0.
	vec3 safeDir = dir + 1e-6 * ( step( 0.0, dir ) * 2.0 - 1.0 );
	vec3 inv = 1.0 / safeDir;

	vec3 t0 = ( uWaterMin - origin ) * inv;
	vec3 t1 = ( uWaterMax - origin ) * inv;
	vec3 tNear = min( t0, t1 );
	vec3 tFar = max( t0, t1 );

	float enter = max( max( tNear.x, tNear.y ), max( tNear.z, 0.0 ) );
	float leave = min( min( tFar.x, tFar.y ), min( tFar.z, len ) );
	return max( leave - enter, 0.0 );
}

// Sunlight fades as it travels down from the surface.
float waterDepthLight( float y ) {
	return exp( -uDepthDarkening * max( uSurfaceY - y, 0.0 ) );
}

// Fraction of a point's color replaced by water color, seen from the camera.
float waterHaze( vec3 worldPos ) {
	return 1.0 - exp( -uWaterDensity * waterPathLength( cameraPosition, worldPos ) );
}

vec3 applyWater( vec3 color, vec3 worldPos ) {
	float light = waterDepthLight( worldPos.y );
	return mix( color * light, uWaterColor * light, waterHaze( worldPos ) );
}
