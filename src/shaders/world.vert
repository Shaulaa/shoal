// Shared vertex shader for the tank's custom surfaces (glass, water, backdrop).
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

void main() {
	vec4 world = modelMatrix * vec4( position, 1.0 );
	vWorldPos = world.xyz;
	vWorldNormal = normalize( mat3( modelMatrix ) * normal );
	vUv = uv;
	gl_Position = projectionMatrix * viewMatrix * world;
}
