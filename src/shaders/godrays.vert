// Light shafts hanging from the water surface along the lamp's direction.
// Each instance is a quad billboarded around its own axis, so it always
// faces the camera without tilting off the light direction.

attribute vec3 aOrigin; // where the shaft meets the surface
attribute vec2 aSize; // x: width at the surface, y: length
attribute float aPhase;

uniform float uTime;
uniform vec3 uLightDir; // unit vector towards the lamp

varying vec2 vUv; // x across the shaft, y: 0 at the surface … 1 at its end
varying vec3 vWorldPos;
varying float vPhase;
varying float vFacing; // 0 when looking straight down the shaft

void main() {
	vec3 down = -normalize( uLightDir );
	// Shafts drift slowly with the moving surface.
	vec3 origin = aOrigin + vec3( sin( uTime * 0.11 + aPhase ) * 0.35, 0.0, cos( uTime * 0.09 + aPhase * 1.7 ) * 0.25 );

	vec3 toCamera = normalize( cameraPosition - origin );
	vec3 sideRaw = cross( down, toCamera );
	float sideLength = length( sideRaw );
	vec3 side = sideLength > 1e-4 ? sideRaw / sideLength : vec3( 1.0, 0.0, 0.0 );

	float along = -position.y;
	float width = aSize.x * ( 0.7 + 0.6 * along ); // light spreads as it goes down
	vec3 world = origin + side * position.x * width + down * along * aSize.y;

	vUv = vec2( position.x + 0.5, along );
	vWorldPos = world;
	vPhase = aPhase;
	vFacing = sideLength;
	gl_Position = projectionMatrix * viewMatrix * vec4( world, 1.0 );
}
