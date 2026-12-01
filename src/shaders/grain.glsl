// Fine surface grain (sand, stone). Fades out once a grain is smaller than a
// pixel, so it never shimmers when the camera moves. Expects noise.glsl.

uniform float uGrainAmount;
uniform float uGrainFrequency;

float surfaceGrain( vec3 p ) {
	vec3 q = p * uGrainFrequency;
	float footprint = length( fwidth( q ) );
	return snoise( q ) * ( 1.0 - smoothstep( 0.35, 1.0, footprint ) ) * uGrainAmount;
}
