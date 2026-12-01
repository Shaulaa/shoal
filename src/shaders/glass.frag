// Thin aquarium glass. Rendered with premultiplied alpha so the reflection
// *adds* light while the tint only slightly dims what's behind. Looking
// straight on it's nearly invisible; at grazing angles Fresnel makes it a
// greenish mirror, like real float glass.
// Expects room.glsl to be prepended.

uniform vec3 uGlassTint;
uniform float uGlassOpacity;
// 1 for walls facing the camera, 0 for the far walls seen through the water:
// light from the room can't reach those, so they don't mirror it.
uniform float uRoomReflection;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
	vec3 n = normalize( vWorldNormal ) * ( gl_FrontFacing ? 1.0 : -1.0 );
	vec3 v = normalize( cameraPosition - vWorldPos );

	float fresnel = fresnelSchlick( dot( n, v ), 0.04 );
	vec3 reflection = roomReflection( reflect( -v, n ) ) * uRoomReflection;

	float alpha = clamp( uGlassOpacity + fresnel * 0.55, 0.0, 1.0 );
	gl_FragColor = vec4( uGlassTint * alpha + reflection * fresnel, alpha );

	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
