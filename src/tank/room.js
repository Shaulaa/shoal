import { Color } from 'three';

/**
 * Uniforms for the fake room reflected in the glass and water surface
 * (see shaders/room.glsl). Shared by reference between materials.
 *
 * @param {typeof import('../config.js').config.room} settings
 */
export function createRoom(settings) {
  const uniforms = {
    uRoomColor: { value: new Color() },
    uRoomLightColor: { value: new Color() },
    uReflectionStrength: { value: 1 },
  };

  function applySettings() {
    uniforms.uRoomColor.value.set(settings.color);
    uniforms.uRoomLightColor.value.set(settings.lightColor);
    uniforms.uReflectionStrength.value = settings.reflection;
  }

  applySettings();
  return { uniforms, applySettings };
}
