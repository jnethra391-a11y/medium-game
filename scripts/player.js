(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  const PLAYABLE_BOUNDS = Object.freeze({
    x: 96,
    y: 64,
    width: 1088, // 96 .. 1184 (between port and starboard hull walls)
    height: 656
  });

  function createPlayer() {
    const width = 44;
    const height = 64;
    return {
      x: 640 - width / 2,
      y: 604 - height,
      width: width,
      height: height,
      vx: 0,
      vy: 0,
      maxSpeed: 280,
      accel: 1850,
      friction: 1650,
      gravity: 960,
      jumpVelocity: -555,
      facing: 1, // 1 right, -1 left
      grounded: true,
      ridingPlatformId: null,
      crouching: false,
      dropThroughTimer: 0,
      animState: "idle", // "idle" | "walk" | "air"
      animTime: 0,
      walkCycle: 0,
      hp: 3,
      maxHp: 3,
      invulnTimer: 0,
      hurtFlashTimer: 0,
      exhaustBubbles: []
    };
  }

  function applyDamage(player, sourceCenterX, amount, audio, effects) {
    if (!player || player.invulnTimer > 0 || player.hp <= 0) {
      return false;
    }

    const dmg = amount || 1;
    player.hp = Math.max(0, player.hp - dmg);
    player.invulnTimer = 1.6;
    player.hurtFlashTimer = 0.28;

    // Fair knockback away from obstacle impact
    const playerCenterX = player.x + player.width / 2;
    const pushDir = playerCenterX >= sourceCenterX ? 1 : -1;
    player.vx = pushDir * 210;
    player.vy = -250;
    player.grounded = false;
    player.ridingPlatformId = null;

    if (effects && GM.Effects) {
      GM.Effects.emitBurst(effects, playerCenterX, player.y + player.height * 0.5, 14, {
        color: ["#fb7185", "#fbbf24", "#ffffff"],
        kind: "spark",
        speedMin: 60,
        speedMax: 180,
        gravity: 90,
        lifeMin: 0.35,
        lifeMax: 0.65
      });
    }

    if (audio) {
      if (player.hp <= 0) {
        audio.playFail();
      } else {
        audio.playDamage();
      }
    }
    return true;
  }

  function updateExhaustBubbles(player, dt) {
    // Emit occasional helmet exhaust bubbles
    if (Math.random() < dt * (player.animState === "walk" ? 5.5 : 2.6)) {
      player.exhaustBubbles.push({
        x: player.x + player.width / 2 - player.facing * 8,
        y: player.y + 8,
        radius: 2 + Math.random() * 2.4,
        vy: -38 - Math.random() * 24,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.45
      });
    }

    for (let i = player.exhaustBubbles.length - 1; i >= 0; i -= 1) {
      const b = player.exhaustBubbles[i];
      b.life += dt;
      b.y += b.vy * dt;
      b.x += Math.sin(b.life * 8) * 14 * dt;
      if (b.life >= b.maxLife) {
        player.exhaustBubbles.splice(i, 1);
      }
    }
  }

  function updatePlayer(player, input, dt, movingPlatforms, conveyorVelocity, effects) {
    const wasGrounded = player.grounded;
    player.animTime += dt;
    if (player.dropThroughTimer > 0) {
      player.dropThroughTimer = Math.max(0, player.dropThroughTimer - dt);
    }
    if (player.invulnTimer > 0) {
      player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    }
    if (player.hurtFlashTimer > 0) {
      player.hurtFlashTimer = Math.max(0, player.hurtFlashTimer - dt);
    }

    const activeMoving = Array.isArray(movingPlatforms) ? movingPlatforms : [];
    const beltVx = typeof conveyorVelocity === "number" ? conveyorVelocity : 0;

    // Carry player smoothly if standing on a moving platform
    if (player.grounded && player.ridingPlatformId) {
      for (let i = 0; i < activeMoving.length; i += 1) {
        const mp = activeMoving[i];
        if (mp.id === player.ridingPlatformId) {
          player.x += mp.dx || 0;
          player.y += mp.dy || 0;
          break;
        }
      }
    }

    const moveLeft =
      input.isKeyDown("ArrowLeft") || input.isKeyDown("KeyA");
    const moveRight =
      input.isKeyDown("ArrowRight") || input.isKeyDown("KeyD");
    const jumpPressed =
      input.wasKeyPressed("ArrowUp") || input.wasKeyPressed("KeyW");
    const downHeld =
      input.isKeyDown("ArrowDown") || input.isKeyDown("KeyS");

    let dir = 0;
    if (moveLeft && !moveRight) dir = -1;
    else if (moveRight && !moveLeft) dir = 1;

    player.crouching = downHeld && player.grounded;

    // Smooth horizontal acceleration & deceleration
    if (dir !== 0) {
      player.facing = dir;
      const targetScale = player.crouching ? 0.55 : 1.0;
      player.vx += dir * player.accel * dt;
      const cap = player.maxSpeed * targetScale;
      if (player.vx > cap) player.vx = cap;
      if (player.vx < -cap) player.vx = -cap;
    } else {
      const decel = player.friction * dt;
      if (Math.abs(player.vx) <= decel) {
        player.vx = 0;
      } else {
        player.vx -= Math.sign(player.vx) * decel;
      }
    }

    // Jump or drop through elevated wooden platform
    if (player.grounded && downHeld && (input.wasKeyPressed("ArrowDown") || input.wasKeyPressed("KeyS"))) {
      // Allow dropping off elevated wooden platforms (not main deck)
      if (player.y + player.height < 600) {
        player.dropThroughTimer = 0.22;
        player.grounded = false;
      }
    } else if (jumpPressed && player.grounded) {
      player.vy = player.jumpVelocity;
      player.grounded = false;
      if (effects && GM.Effects) {
        GM.Effects.emitBurst(effects, player.x + player.width / 2, player.y + player.height, 6, {
          color: "#99f6e4",
          kind: "bubble",
          angleCenter: -Math.PI / 2,
          angleSpread: 1.4,
          speedMin: 35,
          speedMax: 85,
          gravity: -50,
          lifeMin: 0.3,
          lifeMax: 0.6
        });
      }
    }

    // Apply gravity
    player.vy = Math.min(540, player.vy + player.gravity * dt);

    const platforms = GM.Environment.getPlatforms();
    const solidObjects = GM.Environment.getSolidObjects();

    // Horizontal step + conveyor belt push + AABB collision against solid deck objects & hull bounds
    player.x += (player.vx + beltVx) * dt;

    for (let i = 0; i < solidObjects.length; i += 1) {
      const obj = solidObjects[i];
      if (GM.Collision.rectsOverlap(player, obj)) {
        if (player.vx > 0) {
          player.x = obj.x - player.width;
          player.vx = 0;
        } else if (player.vx < 0) {
          player.x = obj.x + obj.width;
          player.vx = 0;
        }
      }
    }

    const clampedH = GM.Collision.clampRectToBounds(player, PLAYABLE_BOUNDS);
    if (clampedH.x !== player.x) {
      player.x = clampedH.x;
      player.vx = 0;
    }

    // Vertical step + AABB collision with main deck, solid objects, and one-way platforms
    const prevBottom = player.y + player.height;
    player.y += player.vy * dt;
    player.grounded = false;
    player.ridingPlatformId = null;

    // 1. Solid deck objects (barrels / crates)
    for (let i = 0; i < solidObjects.length; i += 1) {
      const obj = solidObjects[i];
      if (GM.Collision.rectsOverlap(player, obj)) {
        if (player.vy >= 0 && prevBottom <= obj.y + 12) {
          player.y = obj.y - player.height;
          player.vy = 0;
          player.grounded = true;
        } else if (player.vy < 0) {
          player.y = obj.y + obj.height;
          player.vy = 0;
        }
      }
    }

    // 2. Main deck & static elevated wooden platforms
    for (let i = 0; i < platforms.length; i += 1) {
      const plat = platforms[i];
      if (plat.kind !== "deck" && player.dropThroughTimer > 0) {
        continue;
      }
      if (
        player.vy >= 0 &&
        prevBottom <= plat.y + 14 &&
        GM.Collision.rectsOverlap(player, plat)
      ) {
        player.y = plat.y - player.height;
        player.vy = 0;
        player.grounded = true;
        player.ridingPlatformId = null;
      }
    }

    // 3. Cadence-synchronized moving platforms
    if (player.dropThroughTimer <= 0) {
      for (let i = 0; i < activeMoving.length; i += 1) {
        const mplat = activeMoving[i];
        const snapAllowance = 14 + Math.abs(mplat.dy || 0) + 4;
        if (
          player.vy >= 0 &&
          prevBottom <= mplat.y + snapAllowance &&
          GM.Collision.rectsOverlap(player, mplat)
        ) {
          player.y = mplat.y - player.height;
          player.vy = 0;
          player.grounded = true;
          player.ridingPlatformId = mplat.id;
        }
      }
    }

    // Clamp inside top/bottom playable bounds
    const clampedV = GM.Collision.clampRectToBounds(player, PLAYABLE_BOUNDS);
    player.y = clampedV.y;

    if (!wasGrounded && player.grounded && effects && GM.Effects) {
      GM.Effects.emitBurst(effects, player.x + player.width / 2, player.y + player.height, 5, {
        color: "#cffafe",
        kind: "bubble",
        angleCenter: -Math.PI / 2,
        angleSpread: 2.2,
        speedMin: 25,
        speedMax: 65,
        gravity: -40,
        lifeMin: 0.25,
        lifeMax: 0.5
      });
    }

    // Animation state selection
    if (!player.grounded) {
      player.animState = "air";
    } else if (Math.abs(player.vx) > 12) {
      player.animState = "walk";
      player.walkCycle += (Math.abs(player.vx) / player.maxSpeed) * dt * 11;
    } else {
      player.animState = "idle";
    }

    updateExhaustBubbles(player, dt);
  }

  function renderPlayer(ctx, player) {
    ctx.save();

    // Render helmet exhaust bubbles first
    for (let i = 0; i < player.exhaustBubbles.length; i += 1) {
      const b = player.exhaustBubbles[i];
      const alpha = (1 - b.life / b.maxLife) * 0.75;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.strokeStyle = "#cffafe";
      ctx.fillStyle = "rgba(103, 232, 249, 0.25)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const cx = player.x + player.width / 2;
    const bottomY = player.y + player.height;

    // Subtle ground contact shadow when near a surface
    if (player.grounded) {
      ctx.fillStyle = "rgba(2, 10, 16, 0.42)";
      ctx.beginPath();
      ctx.ellipse(cx, bottomY, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Invulnerability blink & damage tint after cannon hit
    if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 12) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    const idleBob =
      player.animState === "idle" ? Math.sin(player.animTime * 3.1) * 2.2 : 0;
    const walkBob =
      player.animState === "walk" ? Math.abs(Math.sin(player.walkCycle)) * -3 : 0;
    const crouchOffset = player.crouching ? 6 : 0;

    ctx.translate(cx, bottomY + idleBob + walkBob + crouchOffset);
    ctx.scale(player.facing, player.crouching ? 0.9 : 1);

    // Slight forward lean while walking
    if (player.animState === "walk") {
      ctx.rotate(0.06 * (Math.abs(player.vx) / player.maxSpeed));
    }

    const legSwing =
      player.animState === "walk"
        ? Math.sin(player.walkCycle) * 7
        : player.animState === "air"
          ? 4
          : 0;
    const armSwing =
      player.animState === "walk"
        ? -Math.sin(player.walkCycle) * 0.35
        : Math.sin(player.animTime * 2.4) * 0.06;

    // Back air tank / brass pressure pack
    ctx.fillStyle = "#8a6732";
    ctx.strokeStyle = "#2b1d0e";
    ctx.lineWidth = 1.8;
    GM.Renderer.drawRoundedRect(ctx, -18, -44, 9, 22, 4, {
      fill: "#9c7438",
      stroke: "#24190c",
      lineWidth: 1.6
    });

    // Legs & heavy weighted diving boots
    ctx.fillStyle = "#1d3e53";
    ctx.fillRect(-10 - legSwing * 0.4, -22, 8, 15);
    ctx.fillRect(2 + legSwing * 0.4, -22, 8, 15);

    // Weighted brass/iron boots
    ctx.fillStyle = "#4b3826";
    ctx.strokeStyle = "#d4a656";
    ctx.lineWidth = 1.4;
    GM.Renderer.drawRoundedRect(ctx, -12 - legSwing * 0.5, -9, 12, 9, 3, {
      fill: "#4a3725",
      stroke: "#d4a656",
      lineWidth: 1.2
    });
    GM.Renderer.drawRoundedRect(ctx, 1 + legSwing * 0.5, -9, 12, 9, 3, {
      fill: "#4a3725",
      stroke: "#d4a656",
      lineWidth: 1.2
    });

    // Mechanic diving suit torso
    GM.Renderer.drawRoundedRect(ctx, -13, -44, 26, 25, 6, {
      fill: "#265770",
      stroke: "#0e2431",
      lineWidth: 2
    });

    // Brass chest harness & depth gauge
    ctx.fillStyle = "#d4a656";
    ctx.fillRect(-12, -32, 24, 4);
    ctx.fillStyle = "#5eead4";
    ctx.beginPath();
    ctx.arc(3, -36, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#b5853b";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Copper / brass diving helmet with glowing cyan visor (high visual contrast)
    ctx.save();
    ctx.shadowColor = "rgba(94, 234, 212, 0.45)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#c99746";
    ctx.strokeStyle = "#593e18";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -52, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Helmet collar ring
    GM.Renderer.drawRoundedRect(ctx, -11, -43, 22, 5, 2, {
      fill: "#9e7230",
      stroke: "#4a3312",
      lineWidth: 1.2
    });

    // Glowing viewport visor
    ctx.fillStyle = "#082d3b";
    ctx.beginPath();
    ctx.arc(5, -52, 7.2, 0, Math.PI * 2);
    ctx.fill();
    const visorGrad = ctx.createRadialGradient(4, -53, 1, 5, -52, 7);
    visorGrad.addColorStop(0, "#ccfbf1");
    visorGrad.addColorStop(0.55, "#2dd4bf");
    visorGrad.addColorStop(1, "#0e5a6d");
    ctx.fillStyle = visorGrad;
    ctx.beginPath();
    ctx.arc(5, -52, 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#e6c17a";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Front arm holding ship mechanic's brass wrench
    ctx.save();
    ctx.translate(6, -38);
    ctx.rotate(armSwing);

    // Arm sleeve
    GM.Renderer.drawRoundedRect(ctx, -3, 0, 7, 15, 3, {
      fill: "#2f6b87",
      stroke: "#0e2431",
      lineWidth: 1.5
    });

    // Brass wrench / spanner
    ctx.strokeStyle = "#e0b35e";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(2, 13);
    ctx.lineTo(13, 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(15, 9.5, 3.8, 0.35 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  GM.Player = {
    create: createPlayer,
    update: updatePlayer,
    render: renderPlayer,
    applyDamage: applyDamage,
    getPlayableBounds: () => PLAYABLE_BOUNDS
  };
})(window);
