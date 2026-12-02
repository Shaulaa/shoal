import { DirectionalLight, Group, HemisphereLight, Vector3 } from 'three';

/**
 * The aquarium lamp (a directional light from above) plus a weak hemisphere
 * ambient: water-tinted from above, sandy from below.
 *
 * Shadows are static (rocks onto sand), so the caller renders the shadow map
 * once and again only when the light changes; see `onShadowsDirty`.
 *
 * @param {{
 *   bounds: ReturnType<typeof import('./bounds.js').createTankBounds>,
 *   settings: typeof import('../config.js').config.lighting,
 *   onShadowsDirty: () => void,
 * }} deps
 */
export function createLighting({ bounds, settings, onShadowsDirty }) {
  const lamp = new DirectionalLight();
  lamp.name = 'lamp';
  lamp.target.position.copy(bounds.center);
  lamp.castShadow = settings.shadows;
  lamp.shadow.mapSize.setScalar(settings.shadowMapSize);
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.03;

  // Fit the shadow camera to the tank's bounding sphere: valid for any lamp angle.
  const radius = bounds.size.length() / 2;
  const shadowCamera = lamp.shadow.camera;
  shadowCamera.left = -radius;
  shadowCamera.right = radius;
  shadowCamera.top = radius;
  shadowCamera.bottom = -radius;

  const ambient = new HemisphereLight();
  ambient.name = 'ambient';

  const offset = new Vector3();

  function applySettings() {
    lamp.color.set(settings.lampColor);
    lamp.intensity = settings.lampIntensity;
    offset.fromArray(settings.lampDirection).normalize();
    const distance = radius * 2 + 4;
    lamp.position.copy(bounds.center).addScaledVector(offset, distance);
    shadowCamera.near = distance - radius - 1;
    shadowCamera.far = distance + radius + 1;
    shadowCamera.updateProjectionMatrix();

    ambient.color.set(settings.ambientSky);
    ambient.groundColor.set(settings.ambientGround);
    ambient.intensity = settings.ambientIntensity;

    onShadowsDirty();
  }

  const group = new Group();
  group.name = 'lighting';
  group.add(lamp, lamp.target, ambient);

  applySettings();
  return { group, lamp, ambient, applySettings };
}
