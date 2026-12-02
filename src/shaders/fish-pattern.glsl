// Fish coloring, injected into the fragment shader. One shader serves every
// species; uniforms pick the pattern and palette.
//
// Body: countershading (dark back, light belly) + one pattern + eye.
// Fins: translucent with faint rays, blending to a tip color at the edge.

uniform vec3 uFishBack;
uniform vec3 uFishBelly;
uniform vec3 uFishAccent;
uniform vec3 uFishAccent2;
uniform vec3 uFishFin;
uniform vec3 uFishFinTip;
uniform vec3 uFishIris;
uniform float uFishPattern; // 0 stripe, 1 bars, 2 spots, 3 diagonal, 4 nose
uniform float uFishTailSpread; // tail fin half-height at its tip (model space)
uniform vec4 uFishPatternParams; // meaning depends on the pattern (see species.js)
uniform vec3 uFishEye; // x: z, y: y, z: radius (model space)
uniform float uFishHalfHeight;
uniform float uFishGlow;
uniform float uFishFinGlow;

varying vec3 vFishLocal;
varying float vFishPart;
varying vec4 vFishVariant;

vec2 fishHash2( vec2 p ) {
	p = vec2( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ) );
	return fract( sin( p ) * 43758.5453 );
}

// Distance to the nearest jittered cell center (Worley F1).
float fishCells( vec2 p ) {
	vec2 cell = floor( p );
	vec2 f = fract( p );
	float best = 8.0;
	for ( int y = -1; y <= 1; y++ ) {
		for ( int x = -1; x <= 1; x++ ) {
			vec2 o = vec2( float( x ), float( y ) );
			// Limited jitter keeps spots from merging.
			vec2 r = o + 0.15 + 0.7 * fishHash2( cell + o ) - f;
			best = min( best, dot( r, r ) );
		}
	}
	return sqrt( best );
}

// Hue rotation around the gray axis (Rodrigues), shift in turns.
vec3 fishHueShift( vec3 color, float shift ) {
	const vec3 k = vec3( 0.57735 );
	float a = shift * 6.2831853;
	float c = cos( a );
	return color * c + cross( k, color ) * sin( a ) + k * dot( k, color ) * ( 1.0 - c );
}

// Writes albedo, emitted light and an eye mask (for a glossy eye).
void fishSurface( out vec3 albedo, out vec3 emissive, out float eye ) {
	vec3 p = vFishLocal;
	float part = floor( vFishPart + 0.01 );
	float s = clamp( 0.5 - p.z, 0.0, 1.0 );
	vec4 params = uFishPatternParams;
	emissive = vec3( 0.0 );
	eye = 0.0;

	if ( part < 0.5 ) {
		// -1 belly … 1 back
		float h = clamp( p.y / uFishHalfHeight, -1.0, 1.0 );
		albedo = mix( uFishBelly, uFishBack, smoothstep( -0.35, 0.55, h ) );

		if ( uFishPattern < 0.5 ) {
			// Neon stripe along the flank, warm color on the lower rear half.
			float stripe = 1.0 - smoothstep( params.y, params.y + params.z, abs( h - params.x ) );
			stripe *= smoothstep( 0.1, 0.2, s ) * ( 1.0 - smoothstep( 0.62, 0.72, s ) );
			float rear = smoothstep( params.w, params.w + 0.08, s ) * ( 1.0 - smoothstep( -0.05, 0.15, h ) );
			albedo = mix( albedo, uFishAccent2, rear * 0.9 );
			albedo = mix( albedo, uFishAccent, stripe );
			emissive += uFishAccent * stripe * uFishGlow;
		} else if ( uFishPattern < 1.5 ) {
			// Vertical bars, kept off the head, tail root and belly.
			float x = s * params.x + params.w + vFishVariant.z * 0.12;
			float bar = 1.0 - smoothstep( params.y, params.y + params.z, abs( fract( x ) - 0.5 ) );
			bar *= smoothstep( 0.1, 0.18, s ) * ( 1.0 - smoothstep( 0.74, 0.82, s ) );
			bar *= smoothstep( -0.95, -0.45, h );
			albedo = mix( albedo, uFishAccent, bar );
		} else if ( uFishPattern < 2.5 ) {
			// Spots, laid out in model space so they stay round on the flank.
			float d = fishCells( vec2( p.z, p.y ) * params.x + vFishVariant.z * 31.0 );
			float spot = 1.0 - smoothstep( params.y, params.y + params.z, d );
			spot *= smoothstep( 0.12, 0.22, s ) * smoothstep( -0.9, -0.5, h );
			albedo = mix( albedo, uFishAccent, spot );
		} else if ( uFishPattern < 3.5 ) {
			// Diagonal stripes slanting back from the belly.
			float x = s * params.x + h * params.w + vFishVariant.z * 0.2;
			float stripe = 1.0 - smoothstep( params.y, params.y + params.z, abs( fract( x ) - 0.5 ) );
			stripe *= smoothstep( 0.12, 0.2, s ) * ( 1.0 - smoothstep( 0.78, 0.86, s ) );
			albedo = mix( albedo, uFishAccent, stripe * 0.9 );
		} else {
			// Red head fading out behind the gills.
			float head = 1.0 - smoothstep( params.x - 0.06, params.x, s );
			head *= smoothstep( -0.95, -0.4, h );
			albedo = mix( albedo, uFishAccent, head );
			emissive += uFishAccent * head * uFishGlow;
		}

		albedo = fishHueShift( albedo, vFishVariant.x ) * vFishVariant.y;

		// Eye: iris ring around a black pupil, glossy (see roughness override).
		float e = length( vec2( p.z - uFishEye.x, p.y - uFishEye.y ) ) / uFishEye.z;
		eye = 1.0 - smoothstep( 0.85, 1.0, e );
		vec3 eyeColor = mix( uFishIris, vec3( 0.015 ), 1.0 - smoothstep( 0.45, 0.58, e ) );
		albedo = mix( albedo, eyeColor, eye );
	} else {
		// Fins: faint rays (faded out when finer than a pixel), lighter edge.
		float edge = fract( vFishPart + 0.01 ) / 0.9;
		float rayCoord = ( part < 1.5 ? p.y : p.z ) * 150.0;
		float rayFade = 1.0 - smoothstep( 0.4, 1.2, fwidth( rayCoord ) );
		float rays = 1.0 - 0.18 * rayFade * ( 0.5 + 0.5 * sin( rayCoord ) );
		albedo = mix( uFishFin, uFishFinTip, smoothstep( 0.45, 1.0, edge ) ) * rays;
		if ( uFishPattern > 3.5 && part < 1.5 ) {
			// Tail bands: a dark center streak and a dark band on each lobe.
			float spread = mix( 0.03, uFishTailSpread, pow( edge, 0.75 ) );
			float v = abs( p.y ) / spread;
			float dark = 1.0 - smoothstep( 0.18, 0.26, v );
			dark = max( dark, smoothstep( 0.5, 0.58, v ) * ( 1.0 - smoothstep( 0.82, 0.9, v ) ) );
			albedo = mix( albedo, uFishAccent2, dark * smoothstep( 0.15, 0.35, edge ) );
		}
		albedo = fishHueShift( albedo, vFishVariant.x ) * vFishVariant.y;
		emissive = albedo * uFishFinGlow;
	}
}
