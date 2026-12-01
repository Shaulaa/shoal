// Seaweed sway, injected into the vertex shader. Each blade bends with a
// slow current (sine "breathing" + shared noise turbulence, so neighbours
// move together) and flutters with a wave running up its length.
// Expects noise.glsl. uTime comes from the shared water uniforms.

attribute vec4 aRoot; // xyz: root position, w: blade height
attribute float aBend; // 0 at the root, 1 at the tip
attribute float aPhase;
attribute vec2 aFlutter; // horizontal direction the flat blade flaps toward

uniform float uTime;
uniform float uSwayStrength;
uniform float uSwaySpeed;
uniform vec2 uCurrent; // unit vector of the slow current

vec3 seaweedOffset() {
	float t = uTime * uSwaySpeed;
	vec2 root = aRoot.xz;
	float height = aRoot.w;

	float surge = 0.55 + 0.45 * sin( t * 0.7 + dot( root, vec2( 0.31, 0.17 ) ) + aPhase * 0.5 );
	vec2 turbulence = vec2(
		snoise( vec3( root * 0.35, t * 0.22 ) ),
		snoise( vec3( root * 0.35 + 11.7, t * 0.22 ) )
	);
	vec2 drift = uCurrent * surge + turbulence * 0.7;
	float flutter = sin( t * 2.4 - aBend * 5.0 + aPhase ) * 0.18;

	// Quadratic weight: the root stays put, the tip moves most.
	vec2 offset = ( drift * aBend * aBend + aFlutter * flutter * aBend ) * uSwayStrength * height;

	// Bending sideways should lower the tip instead of stretching the blade.
	float drop = dot( offset, offset ) / max( 2.0 * height, 0.1 );
	return vec3( offset.x, -drop * aBend, offset.y );
}
