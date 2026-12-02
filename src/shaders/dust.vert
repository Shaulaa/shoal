// Suspended motes drifting through the water box. `position` holds each
// mote's home as a 0…1 fraction of the box; a slow current and a personal
// wander move it, wrapping around inside the box. No CPU state.

attribute float aSize; // world units

uniform float uTime;
uniform vec3 uBoxMin;
uniform vec3 uBoxMax;
uniform float uPointScale; // pixels per world unit at distance 1

varying float vAlpha;
varying vec3 vWorldPos;

void main() {
	vec3 span = uBoxMax - uBoxMin;
	vec3 current = vec3( 0.012, 0.0, 0.006 ) * uTime;
	vec3 wander = vec3(
		sin( uTime * 0.07 + position.y * 31.0 ),
		sin( uTime * 0.05 + position.z * 23.0 ) * 0.6,
		cos( uTime * 0.06 + position.x * 17.0 )
	) * 0.25;
	vec3 home = fract( position + ( current + wander ) / span );
	vec3 world = uBoxMin + home * span;

	vec4 mv = viewMatrix * vec4( world, 1.0 );
	float size = aSize * uPointScale / -mv.z;
	gl_PointSize = max( size, 1.0 );

	// Fade near the box edges so wrapping motes don't pop, and thin out
	// motes that would be smaller than a pixel instead of letting them flicker.
	vec3 edge = min( home, 1.0 - home );
	vAlpha = smoothstep( 0.0, 0.04, min( edge.x, min( edge.y, edge.z ) ) ) * clamp( size / 1.5, 0.25, 1.0 );
	vWorldPos = world;
	gl_Position = projectionMatrix * mv;
}
