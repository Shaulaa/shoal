// Caustics: the rippling net of light a wavy surface focuses onto the bottom.
//
// Used as a multiplier on the lamp's light inside the directional-light loop
// (see tank/water.js), so the pattern only shows where the lamp actually
// reaches: not in rock shadows, not on faces turned away, fainter at night.
// The pattern itself is a tileable texture rendered once per frame
// (fx/caustics.js), so each lit pixel costs one texture read.
// Expects water.glsl (uSurfaceY) before it.

uniform sampler2D uCausticMap;
uniform float uCausticStrength;
uniform float uCausticTile; // world units one tile of the map covers
uniform vec3 uLightDir; // unit vector towards the lamp

// Multiplier for the lamp's light at worldPos: 1 plus bright caustic lines.
float causticLight( vec3 worldPos ) {
	// The pattern is made at the surface: trace up along the light to find where.
	float rise = max( uSurfaceY - worldPos.y, 0.0 );
	vec2 p = worldPos.xz + uLightDir.xz / max( uLightDir.y, 0.2 ) * rise;
	// Deeper down the lines spread and soften: read a blurrier mip level.
	// Mipmapping also keeps distant caustics from shimmering.
	float c = texture( uCausticMap, p / uCausticTile, rise * 0.35 ).r * 2.6;
	return 1.0 + uCausticStrength * c * exp( -rise * 0.16 );
}
