// Rising bubbles, entirely in the vertex shader: each instance loops from its
// source to the surface on its own clock (no CPU state). Bubbles wobble,
// sway more as they rise and grow a little as the pressure drops.

attribute vec3 aSource;
attribute float aSeed; // 0…1, offsets the loop so bubbles are spread out
attribute float aRadius;
attribute float aSpeed; // units per second
attribute float aSway;

uniform float uTime;
uniform float uSurfaceY;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vFade;

void main() {
	float height = max( uSurfaceY - aSource.y, 0.1 );
	float life = fract( uTime * aSpeed / height + aSeed );
	float t = uTime + aSeed * 37.0;

	float sway = aSway * ( 0.3 + 0.7 * life );
	vec3 center = vec3(
		aSource.x + sin( t * 3.1 ) * 0.02 + sin( life * 7.0 + aSeed * 11.0 ) * sway,
		aSource.y + life * height,
		aSource.z + cos( t * 2.7 ) * 0.02 + cos( life * 6.0 + aSeed * 7.0 ) * sway
	);
	float radius = aRadius * ( 0.8 + 0.4 * life );
	// Rising bubbles flatten and jiggle.
	vec3 shape = vec3( 1.06, 0.86 + 0.08 * sin( t * 11.0 ), 1.06 );
	vec3 world = center + position * radius * shape;

	vWorldPos = world;
	vNormal = normalize( position / shape );
	// Appear at the source, pop at the surface.
	vFade = smoothstep( 0.0, 0.04, life ) * ( 1.0 - smoothstep( 0.95, 1.0, life ) );
	gl_Position = projectionMatrix * viewMatrix * vec4( world, 1.0 );
}
