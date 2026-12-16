(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  /**
   * Axis-aligned bounding box (AABB) overlap check.
   * Expects objects with { x, y, width, height }.
   */
  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  /**
   * Circle-to-circle overlap check.
   * Expects objects with { x, y, radius }.
   */
  function circlesOverlap(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const combinedRadius = a.radius + b.radius;
    return dx * dx + dy * dy <= combinedRadius * combinedRadius;
  }

  /**
   * Checks whether point { x, y } lies inside rectangle { x, y, width, height }.
   */
  function pointInRect(px, py, rect) {
    return (
      px >= rect.x &&
      px <= rect.x + rect.width &&
      py >= rect.y &&
      py <= rect.y + rect.height
    );
  }

  /**
   * Checks whether point { x, y } lies inside circle { x, y, radius }.
   */
  function pointInCircle(px, py, circle) {
    const dx = px - circle.x;
    const dy = py - circle.y;
    return dx * dx + dy * dy <= circle.radius * circle.radius;
  }

  /**
   * Circle-to-AABB overlap check.
   * Expects circle { x, y, radius } and rect { x, y, width, height }.
   */
  function circleRectOverlap(circle, rect) {
    const closestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.width));
    const closestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.height));
    const dx = circle.x - closestX;
    const dy = circle.y - closestY;
    return dx * dx + dy * dy <= circle.radius * circle.radius;
  }

  /**
   * Clamps a rectangular entity { x, y, width, height } within bounds { x, y, width, height }.
   */
  function clampRectToBounds(rect, bounds) {
    const minX = bounds.x;
    const minY = bounds.y;
    const maxX = Math.max(minX, bounds.x + bounds.width - rect.width);
    const maxY = Math.max(minY, bounds.y + bounds.height - rect.height);
    return {
      x: Math.max(minX, Math.min(rect.x, maxX)),
      y: Math.max(minY, Math.min(rect.y, maxY))
    };
  }

  GM.Collision = {
    rectsOverlap: rectsOverlap,
    circlesOverlap: circlesOverlap,
    pointInRect: pointInRect,
    pointInCircle: pointInCircle,
    circleRectOverlap: circleRectOverlap,
    clampRectToBounds: clampRectToBounds
  };
})(window);
