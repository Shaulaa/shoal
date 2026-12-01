import { Box3, Vector3 } from 'three';

/**
 * Derived tank volumes, computed once from config.tank so there's a single
 * source of truth for the camera, the tank meshes and (later) the simulation.
 *
 * @param {typeof import('../config.js').config.tank} tank
 */
export function createTankBounds(tank) {
  const { width, height, depth, glassThickness, sandDepth, waterGap } = tank;
  const halfW = width / 2;
  const halfD = depth / 2;

  const floorY = glassThickness;
  const sandTopY = floorY + sandDepth; // average; the real surface comes from sand.heightAt()
  const surfaceY = height - waterGap;

  // Outside faces of the glass box.
  const outer = new Box3(new Vector3(-halfW, 0, -halfD), new Vector3(halfW, height, halfD));

  // The water: inside the glass, from the glass floor up to the surface.
  const inner = new Box3(
    new Vector3(-halfW + glassThickness, floorY, -halfD + glassThickness),
    new Vector3(halfW - glassThickness, surfaceY, halfD - glassThickness),
  );

  return {
    outer,
    inner,
    floorY,
    sandTopY,
    surfaceY,
    center: outer.getCenter(new Vector3()),
    size: outer.getSize(new Vector3()),
    innerSize: inner.getSize(new Vector3()),
  };
}
